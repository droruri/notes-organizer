#!/usr/bin/env python3
"""Ralph loop stats for the Herdr app's session-stats panel. Started in the background by
run-ralph.sh when the loop runs inside herdr.

Follows the newest phase log (logs/issue-N.<phase>.log, claude stream-json) and writes the same
state file the Claude Code hook (~/.claude/hooks/herdr-stats.py) writes for interactive sessions,
to ~/.claude/herdr-stats/ralph-<terminal>.json: model, loaded context, context tokens at start and
now, skills used, last action, a timeline, every subagent, and the phase, cost and earlier phases.

It also tracks what fills each context window (the main session's and every subagent's): the
startup prompt, each file read, each command's output, edits, skill text, subagent reports and
Claude's own writing. Each item's size is estimated from its text and then scaled so that every
turn's items add up to the exact growth the API reports in `usage`.

The panel shows it while the loop's terminal is focused.

Usage: ralph-stats.py <logs-dir> <loop-pid> <terminal>   (exits when loop-pid ends)
"""
import glob
import json
import os
import re
import subprocess
import sys
import threading
import time

STATE_DIR = os.path.expanduser("~/.claude/herdr-stats")
MAX_EVENTS = 20
MAX_SUBS = 8
MAX_SUB_EVENTS = 8
MAX_TOP = 8
CHARS_PER_TOKEN = 3.6
IMAGE_TOKENS = 1600
CD_PREFIX = re.compile(r"^\s*cd\s+(\"[^\"]*\"|'[^']*'|\S+)\s*(&&|;)\s*")

LOG_RE = re.compile(r"issue-(\d+)\.(build|review|merge)\.log$")

PHASE_GOAL = {
    "build": "Claude writes the code for this issue on its own branch, runs the checks, and opens a PR.",
    "review": "A fresh Claude has reviewer agents check the PR against the repo rules and the issue, "
              "then fixes what they find.",
    "merge": "CI failed or the merge script could not finish, so Claude reads the failure, fixes it, "
             "and merges the PR.",
}

# Where each tool's text lands in the context breakdown.
TOOL_KIND = {"Read": "files", "NotebookRead": "files", "Bash": "commands", "Edit": "edits",
             "Write": "edits", "NotebookEdit": "edits", "Skill": "skills", "Agent": "agents",
             "Grep": "commands", "Glob": "commands"}


def context_tokens(usage):
    if not isinstance(usage, dict):
        return None
    return sum(int(usage.get(k) or 0) for k in
               ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))


def one_line(s, n=90):
    s = " ".join(str(s).split())
    return s if len(s) <= n else s[: n - 1] + "…"


def text_size(content):
    """Characters of text plus a token allowance for images, in a tool result's content."""
    if isinstance(content, str):
        return len(content)
    chars = 0
    for c in content if isinstance(content, list) else []:
        if isinstance(c, dict):
            if c.get("type") == "image":
                chars += int(IMAGE_TOKENS * CHARS_PER_TOKEN)
            else:
                chars += len(str(c.get("text", "")))
    return chars


def first_text(content):
    if isinstance(content, str):
        return content
    for c in content if isinstance(content, list) else []:
        if isinstance(c, dict) and c.get("type") == "text":
            return str(c.get("text", ""))
    return ""


def describe_tool(name, inp, cwd):
    """(label, why): what the call is, and Claude's own reason for it when it gave one."""
    if not isinstance(inp, dict):
        return name, ""
    if name == "Bash":
        cmd = str(inp.get("command", ""))
        cmd = CD_PREFIX.sub("", cmd.replace(cwd, ".") if cwd else cmd)
        return "$ " + one_line(cmd, 160), one_line(inp.get("description", ""), 120)
    if name in ("Read", "Edit", "Write", "NotebookEdit"):
        path = str(inp.get("file_path") or inp.get("notebook_path") or "")
        return "%s %s" % (name, os.path.relpath(path, cwd) if cwd and path.startswith(cwd) else path), ""
    if name == "Skill":
        return "Skill " + str(inp.get("skill", "")), ""
    if name == "Agent":
        return ("Agent %s: %s" % (inp.get("subagent_type", "general-purpose"), inp.get("description", "")),
                one_line(inp.get("prompt", ""), 160))
    if name in ("Grep", "Glob"):
        return "%s %s" % (name, one_line(inp.get("pattern", ""), 60)), ""
    return name + " " + one_line(json.dumps(inp), 70), ""


class Item:
    """One piece of a context window: the startup prompt, one tool call and its result, ..."""

    def __init__(self, kind, label, why="", chars=0):
        self.kind, self.label, self.why = kind, label, why
        self.chars = chars
        self.tok = 0
        self.calibrated = False

    def size(self):
        """Exact share once its turn is measured, else the estimate from its text."""
        return self.tok if self.calibrated else self.chars / CHARS_PER_TOKEN

    def out(self):
        return [self.kind, self.label, self.why, round(self.size())]


class Proc:
    """One context window: a claude session or a subagent."""

    def __init__(self, label, kind):
        self.label, self.kind = label, kind
        self.model = None
        self.loaded = None  # init summary (sessions only)
        self.task = ""  # a subagent's prompt
        self.ctx_start = self.ctx_now = None
        self.skills = {}
        self.tool_uses = 0
        self.last = ""
        self.last_why = ""
        self.status = "working"
        self.started = time.time()
        self.finished = None
        self.events = []
        self.items = []  # what the context holds now
        self.fresh = []  # items added since the last usage report
        self.pending = {}  # tool_use_id -> Item waiting for its result
        self.writing = None  # Claude's own text and thinking, one running item
        self.write_chars = 0
        self.msg_id = None
        self.turns_seen = 0  # API calls: each one re-sends the whole context
        self.out_tok = 0  # tokens Claude wrote (text, thinking, tool calls)
        self.last_out = 0
        self.read_tok = 0  # context tokens sent, summed over every call

    def usage(self, msg):
        """A new assistant message: its usage is the exact context size before it was written."""
        if msg.get("model"):
            self.model = msg["model"]
        out = int((msg.get("usage") or {}).get("output_tokens") or 0)
        if msg.get("id") == self.msg_id:
            self.out_tok += max(0, out - self.last_out)
            self.last_out = max(out, self.last_out)
            return
        self.msg_id = msg.get("id")
        self.turns_seen += 1
        self.out_tok += out
        self.last_out = out
        n = context_tokens(msg.get("usage"))
        if not n:
            return
        self.read_tok += n
        prev = self.ctx_now
        if self.ctx_start is None:
            self.ctx_start = n
        self.ctx_now = n
        if prev is None:
            what = ("System prompt, tool definitions, CLAUDE.md files, the skill and agent lists, "
                    "and the phase instructions with the issue text"
                    if self.kind == "session" else "Its system prompt and the task it was given")
            start = Item("startup", "Startup prompt", what)
            start.tok, start.calibrated = n, True
            self.items, self.fresh = [start], []
            return
        delta = n - prev
        if delta < -0.3 * prev:  # compacted: everything earlier is now one summary
            summary = Item("summary", "Compacted summary", "Claude summarised the earlier work to free space")
            summary.tok, summary.calibrated = n, True
            self.items, self.fresh, self.writing = [summary], [], None
            return
        self.calibrate(max(0, delta))

    def calibrate(self, delta):
        """Share this turn's exact growth between the items added in it, by estimated size."""
        if self.write_chars:
            if self.writing is None:
                self.writing = Item("claude", "Claude's own writing and thinking",
                                    "What Claude wrote between tool calls: plans, notes, reasoning")
                self.writing.calibrated = True
                self.items.append(self.writing)
        est = [(it, it.chars / CHARS_PER_TOKEN) for it in self.fresh]
        writing_est = self.write_chars / CHARS_PER_TOKEN
        total = sum(e for _, e in est) + writing_est
        scale = min(1.0, delta / total) if total else 0.0
        for it, e in est:
            it.tok += e * scale
            it.calibrated = True
        rest = delta - sum(e * scale for _, e in est)
        if self.writing is not None:
            # Anything the estimates do not cover is Claude's writing (thinking is often not in
            # the log as text).
            self.writing.tok += max(0.0, rest)
        self.fresh, self.write_chars = [], 0

    def tool(self, tool_id, name, inp, cwd):
        self.tool_uses += 1
        if name == "Skill" and isinstance(inp, dict):
            skill = str(inp.get("skill", "?"))
            self.skills[skill] = self.skills.get(skill, 0) + 1
        self.last, self.last_why = describe_tool(name, inp, cwd)
        it = Item(TOOL_KIND.get(name, "other"), self.last, self.last_why,
                  len(json.dumps(inp)) if isinstance(inp, dict) else 0)
        self.items.append(it)
        self.fresh.append(it)
        self.pending[tool_id] = it
        self.events.append([time.time(), it])
        del self.events[:-MAX_SUB_EVENTS]
        return it

    def result(self, tool_id, content):
        it = self.pending.pop(tool_id, None)
        if it is not None:
            it.chars += text_size(content)
            if it not in self.fresh:
                self.fresh.append(it)

    def context(self):
        order = ["startup", "summary", "files", "commands", "edits", "skills", "agents", "claude", "other"]
        buckets = {}
        for it in self.items:
            buckets[it.kind] = buckets.get(it.kind, 0) + it.size()
        if self.write_chars:
            buckets["claude"] = buckets.get("claude", 0) + self.write_chars / CHARS_PER_TOKEN
        if "startup" not in buckets and "summary" not in buckets and self.ctx_now:
            # No usage in the log for this context (some subagents): the rest is its startup.
            buckets["startup"] = max(0, self.ctx_now - sum(buckets.values()))
        top = sorted((it for it in self.items if it.kind not in ("startup", "summary", "claude")),
                     key=lambda it: -it.size())[:MAX_TOP]
        return {"buckets": [[k, round(buckets[k])] for k in order if buckets.get(k)],
                "top": [it.out() for it in top if it.size() >= 50]}


def event_out(time_, who, it):
    if isinstance(it, Item):
        return [time_, who, it.label, {"why": it.why, "tok": round(it.size())}]
    return [time_, who, it]


# ── the startup prompt: what every turn carries, and which parts the runs use ──

SKIP_DIRS = {"node_modules", ".git", "dist", "build", "tests", "evals", "benchmarks"}
PROMPT_WRAPPER_CHARS = 700  # run-ralph.sh's text around the instructions and the issue


def frontmatter(path):
    """The YAML front matter of a SKILL.md or agent file, flat (folded lines joined)."""
    try:
        with open(path, errors="replace") as f:
            text = f.read(20000)
    except OSError:
        return {}
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    out, key = {}, None
    for line in text[3:end if end > 0 else 0].split("\n"):
        m = re.match(r"^([\w-]+):\s*(.*)$", line)
        if m:
            key, val = m.group(1), m.group(2).strip()
            out[key] = "" if val in ("|", ">", "|-", ">-") else val.strip("\"'")
        elif key and line[:1] in (" ", "\t"):
            out[key] = (out[key] + " " + line.strip()).strip()
    return out


def walk_files(root, name_ok, max_depth=4):
    base = root.rstrip("/").count("/")
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".")]
        if d.count("/") - base >= max_depth:
            dirs[:] = []
        for f in files:
            if name_ok(f):
                yield os.path.join(d, f)


def definitions(cwd, plugins):
    """name -> (file, source) for every skill and agent the run could list."""
    skills, agents = {}, {}
    for path in glob.glob(os.path.join(cwd, ".claude/skills/*/SKILL.md")):
        skills[os.path.basename(os.path.dirname(path))] = (path, "project .claude/skills")
    for path in glob.glob(os.path.join(cwd, ".claude/agents/*.md")):
        agents[os.path.basename(path)[:-3]] = (path, "project .claude/agents")
    for pl in plugins:
        root, name = pl.get("path", ""), pl.get("name", "?")
        if not isinstance(pl, dict) or not os.path.isdir(root):
            continue
        if os.path.isdir(os.path.join(root, "skills")):
            for path in walk_files(os.path.join(root, "skills"), lambda f: f == "SKILL.md"):
                skills.setdefault("%s:%s" % (name, os.path.basename(os.path.dirname(path))),
                                  (path, "plugin " + name))
        for path in glob.glob(os.path.join(root, "agents/*.md")):
            agents.setdefault("%s:%s" % (name, os.path.basename(path)[:-3]), (path, "plugin " + name))
    return skills, agents


def file_tokens(path):
    try:
        return os.path.getsize(path) / CHARS_PER_TOKEN
    except OSError:
        return 0


class Fixed:
    """The startup prompt of one claude run, split into the parts it is made of."""

    def __init__(self, init, ralph_home, phase, issue):
        # The worktree is removed after a merge: read the same files from the main checkout then.
        self.cwd = init.get("cwd") or ""
        if not os.path.isfile(os.path.join(self.cwd, "CLAUDE.md")):
            self.cwd = ralph_home
        self.tools = [t for t in init.get("tools") or [] if isinstance(t, str)]
        plugins = [x for x in init.get("plugins") or [] if isinstance(x, dict)]
        defs_skills, defs_agents = definitions(self.cwd, plugins)
        self.items = []  # [type, name, tokens or None, source, note]
        for name in init.get("skills") or []:
            path, source = defs_skills.get(name, (None, "built-in"))
            fm = frontmatter(path) if path else {}
            if fm.get("disable-model-invocation") == "true":
                continue  # only a slash command: not listed to the model
            tok = (len(name) + len(fm.get("description", "")) + 4) / CHARS_PER_TOKEN if path else None
            self.items.append(["skill", name, tok, source, ""])
        for name in init.get("agents") or []:
            path, source = defs_agents.get(name, (None, "built-in"))
            fm = frontmatter(path) if path else {}
            tok = (len(name) + len(fm.get("description", "")) + 20) / CHARS_PER_TOKEN if path else None
            self.items.append(["agent", name, tok, source, ""])
        for name in self.tools:
            self.items.append(["tool", "Agent" if name == "Task" else name, None, "--tools", ""])
        parts = [shared for shared in ("shared", phase) + (("review",) if phase == "build" else ())]
        instructions = sum(file_tokens(os.path.join(ralph_home, "ralph", x + ".md")) for x in parts)
        memory = (init.get("memory_paths") or {}).get("auto")
        self.parts = [
            ["instructions", instructions + PROMPT_WRAPPER_CHARS / CHARS_PER_TOKEN,
             "ralph/%s.md" % ", ".join(parts)],
            ["issue", len(issue) / CHARS_PER_TOKEN, "the issue's title, body and checklist"],
            ["claude_md", file_tokens(os.path.join(self.cwd, "CLAUDE.md")), "CLAUDE.md at the repo root"],
            ["memory", file_tokens(os.path.join(memory, "MEMORY.md")) if memory else 0, "auto-memory index"],
            ["skills_list", sum(i[2] or 0 for i in self.items if i[0] == "skill"),
             "%d skills: name and description of each" % sum(1 for i in self.items if i[0] == "skill")],
            ["agents_list", sum(i[2] or 0 for i in self.items if i[0] == "agent"),
             "%d agents: name and description of each" % sum(1 for i in self.items if i[0] == "agent")],
        ]

    def out(self, startup, turns, used_now, history, resumed=0):
        """The parts (the rest is Claude Code's own system prompt and tool definitions), and
        every listed item with how often runs use it."""
        known = sum(p[1] for p in self.parts)
        parts = [[k, round(n), note] for k, n, note in self.parts if n >= 1]
        parts.append(["system", round(max(0, (startup or 0) - known)),
                      "Claude Code's own rules and the definitions of %d tools (%s)"
                      % (len(self.tools), ", ".join(self.tools))])
        if resumed > 0:
            parts.append(["resumed", round(resumed),
                          "the earlier run in this phase, carried over when claude was re-invoked"])
        runs = history.get("runs", 0) + 1
        rules = rules_text(self.cwd)
        items = []
        for typ, name, tok, source, _ in self.items:
            key = "%s:%s" % (typ, name)
            items.append({"type": typ, "name": name, "tok": round(tok) if tok else None,
                          "source": source, "now": used_now.get(key, 0),
                          "runs_used": history.get(key, 0) + (1 if used_now.get(key) else 0),
                          "runs": runs, "rule": named_in(rules, name)})
        return {"total": (startup or 0) + max(0, resumed), "turns": turns, "parts": parts, "items": items}


def rules_text(cwd):
    """The files a ralph run follows that may name a skill or agent: CLAUDE.md files and ralph/*.md."""
    out = []
    for pat in ("CLAUDE.md", "*/CLAUDE.md", "*/*/CLAUDE.md", "ralph/*.md"):
        for path in glob.glob(os.path.join(cwd, pat)):
            try:
                with open(path, errors="replace") as f:
                    out.append((os.path.relpath(path, cwd), f.read()))
            except OSError:
                pass
    return out


def named_in(rules, name):
    """The first of those files that names this item, as `name`, /name or plugin:name."""
    short = name.split(":")[-1]
    alts = [r"`%s`" % re.escape(short), r"/%s(?![\w-])" % re.escape(short)]
    if ":" in name:
        alts.append(re.escape(name))
    pat = re.compile("|".join(alts))
    for path, text in rules:
        if pat.search(text):
            return path
    return None


def scan_log(path):
    """[{"tool:Bash", "skill:tdd", ...}, ...]: what each claude run in a phase log used."""
    runs = []
    try:
        with open(path, errors="replace") as f:
            for line in f:
                if '"subtype":"init"' in line[:80]:
                    if '"parent_tool_use_id":null' in line or '"parent_tool_use_id"' not in line:
                        runs.append(set())
                elif '"tool_use"' in line and runs:
                    try:
                        ev = json.loads(line)
                    except ValueError:
                        continue
                    for c in (ev.get("message") or {}).get("content") or []:
                        if isinstance(c, dict) and c.get("type") == "tool_use":
                            runs[-1].update(used_keys(c.get("name"), c.get("input")))
    except OSError:
        pass
    return runs


def used_keys(name, inp):
    keys = {"tool:" + ("Agent" if name == "Task" else str(name))}
    if isinstance(inp, dict):
        if name == "Skill":
            keys.add("skill:" + str(inp.get("skill", "")))
        if name in ("Agent", "Task"):
            keys.add("agent:" + str(inp.get("subagent_type") or "general-purpose"))
    return keys


class History(threading.Thread):
    """Usage counts over every earlier phase log, rescanned in the background."""

    def __init__(self, logs_dir):
        super().__init__(daemon=True)
        self.logs_dir, self.cache, self.lock = logs_dir, {}, threading.Lock()

    def run(self):
        while True:
            for path in glob.glob(os.path.join(self.logs_dir, "issue-*.log")):
                try:
                    sig = (os.path.getsize(path), os.path.getmtime(path))
                except OSError:
                    continue
                if self.cache.get(path, (None,))[0] != sig:
                    runs = scan_log(path)
                    with self.lock:
                        self.cache[path] = (sig, runs)
            time.sleep(300)

    def counts(self, skip):
        """{"runs": n, "<type>:<name>": runs that used it}, leaving out the log being followed."""
        out = {"runs": 0}
        with self.lock:
            for path, (_, runs) in self.cache.items():
                if path == skip:
                    continue
                out["runs"] += len(runs)
                for keys in runs:
                    for k in keys:
                        out[k] = out.get(k, 0) + 1
        return out


WRITE_TOOLS = {"Write": "written", "Edit": "edited", "MultiEdit": "edited", "NotebookEdit": "edited"}


SHELL_WRITE_RE = re.compile(r"(?:^|[\s;&|])(?:\d?>>?|tee(?:\s+-a)?)\s*['\"]?([~\w./-]+)")
CD_RE = re.compile(r"^\s*cd\s+['\"]?([^'\"\s;&]+)")


def shell_writes(cmd, cwd):
    """Files a shell command writes with > / >> / tee (a heuristic: variables and scripts are missed)."""
    m = CD_RE.match(cmd)
    base = os.path.expanduser(m.group(1)) if m else cwd
    # Only the command line itself: no heredoc body, no quoted code (awk, python -c) with its own ">".
    line = re.sub(r"'[^']*'|\"[^\"]*\"", "", cmd.split("<<")[0])
    out = []
    for path in SHELL_WRITE_RE.findall(line):
        if path.startswith("/dev/") or path.endswith(".tmp") or not re.search(r"[A-Za-z]", path):
            continue
        path = os.path.expanduser(path)
        out.append(os.path.normpath(os.path.join(base or "/", path)))
    return out


def note_file(files, name, inp, when, cwd="", who="main"):
    """Record a file Claude wrote or edited: path -> how (first action), edits, last time."""
    if not isinstance(inp, dict):
        return
    if name == "Bash":
        paths, how = shell_writes(str(inp.get("command", "")), cwd), "shell"
    else:
        path, how = inp.get("file_path") or inp.get("notebook_path"), WRITE_TOOLS.get(name)
        paths = [path] if how and isinstance(path, str) else []
    for path in paths:
        f = files.setdefault(path, {"path": path, "how": how, "edits": 0, "first": when, "who": who})
        f["edits"] += 1
        f["at"] = when


class PhaseLog:
    def __init__(self, path):
        self.path, self.offset, self.buf = path, 0, ""
        m = LOG_RE.search(path)
        self.issue, self.phase = (m.group(1), m.group(2)) if m else ("?", "?")
        self.ralph_home = os.path.dirname(os.path.dirname(os.path.abspath(path)))
        self.issue_title, self.issue_body = issue_text(self.issue, self.ralph_home)
        self.fixed = None
        self.used = {}  # "<type>:<name>" -> calls in this phase (main session and subagents)
        self.sessions, self.subs, self.bg = [], {}, {}
        self.cost = 0.0
        self.turns = 0
        self.done = False
        self.error = False
        self.limit_until = None
        self.cwd = None
        self.events = []
        self.steps = []  # [time, step number, the progress file's step line]
        self.started = None
        self.finished = None
        self.model = None
        self.files = {}  # path -> what Claude did to it (see note_file)

    def note(self, who, what):
        self.events.append([time.time(), who, what])
        del self.events[:-MAX_EVENTS]

    def read(self):
        try:
            with open(self.path, "r", errors="replace") as f:
                f.seek(self.offset)
                chunk = f.read()
                self.offset = f.tell()
        except OSError:
            return False
        if not chunk:
            return False
        self.buf += chunk
        *lines, self.buf = self.buf.split("\n")
        for line in lines:
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            if isinstance(ev, dict):
                self.event(ev)
        return True

    def sub(self, tool_use_id, desc="", kind="agent"):
        s = self.subs.get(tool_use_id)
        if s is None:
            s = self.subs[tool_use_id] = Proc(desc or tool_use_id[-6:], kind)
        return s

    def proc(self, parent):
        if parent:
            return self.sub(parent)
        return self.sessions[-1] if self.sessions else None

    def event(self, ev):
        t, st, parent = ev.get("type"), ev.get("subtype"), ev.get("parent_tool_use_id")
        if t == "system" and st == "init" and not parent:
            p = Proc("session %d" % (len(self.sessions) + 1), "session")
            p.model = ev.get("model")
            self.cwd = ev.get("cwd") or self.cwd
            p.loaded = {
                "tools": ev.get("tools") or [],
                "skills": ev.get("skills") or [],
                "agents": ev.get("agents") or [],
                "plugins": [x.get("name", "?") if isinstance(x, dict) else str(x)
                            for x in ev.get("plugins") or []],
                "mcp": [x.get("name", "?") if isinstance(x, dict) else str(x)
                        for x in ev.get("mcp_servers") or []],
            }
            self.sessions.append(p)
            self.started = self.started or time.time()
            self.model = p.model
            self.fixed = Fixed(ev, self.ralph_home, self.phase, self.issue_title + "\n" + self.issue_body)
            self.done = False
            self.note("main", "claude started (%s)" % (p.model or "?"))
        elif t == "assistant":
            msg = ev.get("message") or {}
            proc = self.proc(parent)
            if proc is None:
                return
            proc.usage(msg)
            for c in msg.get("content") or []:
                if not isinstance(c, dict):
                    continue
                if c.get("type") == "tool_use":
                    for k in used_keys(c.get("name"), c.get("input")):
                        self.used[k] = self.used.get(k, 0) + 1
                    if not parent:
                        self.step_mark(c.get("input"))
                    note_file(self.files, c.get("name"), c.get("input"), time.time(), self.cwd or "",
                              proc.label if parent else "main")
                    it = proc.tool(c.get("id", "?"), c.get("name", "?"), c.get("input"), self.cwd)
                    self.events.append([time.time(), proc.label if parent else "main", it])
                    del self.events[:-MAX_EVENTS]
                    if c.get("name") == "Agent" and isinstance(c.get("input"), dict):
                        s = self.sub(c.get("id", "?"), c["input"].get("description", ""))
                        s.kind = c["input"].get("subagent_type") or "general-purpose"
                        s.task = str(c["input"].get("prompt", ""))
                elif c.get("type") in ("text", "thinking"):
                    proc.write_chars += len(str(c.get("text") or c.get("thinking") or ""))
        elif t == "system" and st == "task_started":
            tid = ev.get("tool_use_id") or ev.get("task_id") or "?"
            if ev.get("task_type") == "local_agent":
                s = self.sub(tid, ev.get("description", ""))
                s.kind = ev.get("subagent_type") or s.kind
            else:
                self.bg[ev.get("task_id")] = one_line(ev.get("description", ""), 70)
        elif t == "system" and st == "task_progress":
            tid = ev.get("tool_use_id")
            if tid in self.subs:
                s = self.subs[tid]
                total = (ev.get("usage") or {}).get("total_tokens")
                if total and s.ctx_now is None:
                    s.ctx_now = total
        elif t == "system" and st == "task_notification":
            tid = ev.get("tool_use_id")
            if tid in self.subs:
                sub = self.subs[tid]
                sub.status = "error" if ev.get("status") in ("failed", "killed") else "done"
                sub.finished = time.time()
                self.note(sub.label, "finished (%s)" % ev.get("status"))
            self.bg.pop(ev.get("task_id"), None)
        elif t == "user":
            proc = self.proc(parent)
            for c in (ev.get("message") or {}).get("content") or []:
                if not isinstance(c, dict):
                    continue
                if c.get("type") == "text" and parent and parent in self.subs and not self.subs[parent].task:
                    self.subs[parent].task = str(c.get("text", ""))
                if c.get("type") != "tool_result":
                    continue
                if proc is not None:
                    proc.result(c.get("tool_use_id"), c.get("content"))
                if not parent and c.get("tool_use_id") in self.subs:
                    s = self.subs[c["tool_use_id"]]
                    if s.status == "working":
                        s.status = "error" if c.get("is_error") else "done"
                        s.finished = time.time()
        elif t == "rate_limit_event":
            info = ev.get("rate_limit_info") or {}
            if info.get("status") == "rejected":
                self.limit_until = info.get("resetsAt")
                self.note("main", "usage limit reached")
        elif t == "result":
            self.done = True
            self.error = bool(ev.get("is_error"))
            self.cost = float(ev.get("total_cost_usd") or self.cost)
            self.turns += int(ev.get("num_turns") or 0)
            self.finished = time.time()
            if self.sessions:
                self.sessions[-1].status = "error" if self.error else "done"
            self.note("main", "claude run finished: $%.2f, %d turns" % (self.cost, self.turns))

    def step_mark(self, inp):
        """A progress-file write ("step: 5 (TDD) — in progress") marks where the phase is."""
        if not isinstance(inp, dict):
            return
        text = "\n".join(str(inp.get(k, "")) for k in ("content", "new_string", "command"))
        m = STEP_RE.search(text)
        if m:
            num, line = int(m.group(1)), one_line(m.group(0).split("\\n")[0], 160)
        else:
            # The progress file is not always written: recognise the steps' telltale commands.
            hit = next(((n, what) for pat, n, what in STEP_HINTS if pat.search(text)), None)
            if not hit or any(x[1] >= hit[0] for x in self.steps):
                return
            num, line = hit[0], "%s (seen in its commands)" % hit[1]
        if not self.steps or self.steps[-1][2] != line:
            self.steps.append([time.time(), num, line])
            self.note("main", "progress: " + line)

    def out(self):
        """This phase for the panel: where it got to, and what it did."""
        return {"issue": self.issue, "phase": self.phase, "state": self.state(), "cost": self.cost,
                "turns": self.turns, "model": self.model, "started": self.started,
                "finished": self.finished, "steps": self.steps[-20:],
                "log": [event_out(*e) for e in self.events[-60:]]}

    def state(self):
        if self.limit_until and not self.done:
            return "blocked"
        if self.done:
            return "error" if self.error else "done"
        return "working"


STEP_RE = re.compile(r"step:\s*(\d+)[^\n]*")
STEP_NAME_RE = re.compile(r"^(\d+)\. \*\*(.+?)\*\*", re.M)
STEP_HINTS = [
    (re.compile(r"git (checkout -b|switch -c)|git worktree add"), 3, "branch created"),
    (re.compile(r"docs/plan|\.plan\.md"), 4, "planning"),
    (re.compile(r"vitest|pnpm[^\n]*test\b|vp test"), 5, "tests running"),
    (re.compile(r"ralph-checks\.sh|pnpm (lint|typecheck)"), 6, "local checks"),
    (re.compile(r"gh pr create|pulls -f title|/pulls\b.*-X POST"), 7, "PR opened"),
    (re.compile(r"/merge\b|merge_method"), 10, "merging"),
]
PHASE_STEPS = {"build": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "review": [0, 8, 9], "merge": [0, 10, 11]}


def step_names(ralph_home):
    """{number: name} from the ralph prompts, e.g. 5: "TDD Phase"."""
    names = {}
    for x in ("shared", "build", "review", "merge"):
        try:
            with open(os.path.join(ralph_home, "ralph", x + ".md")) as f:
                for m in STEP_NAME_RE.finditer(f.read()):
                    names.setdefault(int(m.group(1)), m.group(2).rstrip(":").strip())
        except OSError:
            pass
    return names


def progress_file(log):
    """The issue's progress file, as the phases left it (worktree first, then the main checkout)."""
    for root in (log.cwd, log.ralph_home):
        if not root:
            continue
        try:
            with open(os.path.join(root, "logs", "issue-%s.progress.md" % log.issue)) as f:
                return f.read()[:3000]
        except OSError:
            pass
    return ""


def ledger(ralph_home, last=60):
    """Per phase over the last runs in logs/ralph-costs.tsv: runs, cost, turns, seconds, errors."""
    rows = []
    try:
        with open(os.path.join(ralph_home, "logs", "ralph-costs.tsv")) as f:
            for line in f.read().splitlines()[1:]:
                c = line.split("\t")
                if len(c) >= 8:
                    rows.append(c)
    except OSError:
        return {}
    rows = rows[-last:]
    out = {"runs": len(rows), "issues": len({r[1] for r in rows})}
    for phase in ("build", "review", "merge"):
        rs = [r for r in rows if r[2] == phase]
        if rs:
            num = lambda i: [float(r[i]) for r in rs if r[i].replace(".", "", 1).isdigit()]
            out[phase] = {"runs": len(rs), "cost": sum(num(5)) / len(rs), "turns": sum(num(4)) / len(rs),
                          "seconds": sum(num(6)) / len(rs), "errors": sum(1 for r in rs if r[7] == "true"),
                          "models": sorted({r[3] for r in rs})}
    return out


def ralph_tips(log, st, led):
    """What would make the next ralph runs cheaper or faster, each with a prompt or command."""
    tips = []
    fixed = st.get("fixed") or {}
    unused = [i for i in fixed.get("items", []) if i.get("runs_used") == 0 and not i.get("rule")]
    tok = sum(i.get("tok") or 0 for i in unused)
    calls = st.get("calls") or 0
    if tok > 500 and any(i["type"] == "skill" or i["source"].startswith("plugin ") for i in unused):
        names = ", ".join('"%s": "off"' % i["name"] for i in unused
                          if i["type"] == "skill" and not i["source"].startswith("plugin "))
        plugins = sorted({i["source"][7:] for i in unused if i["source"].startswith("plugin ")}
                         - {i["source"][7:] for i in fixed.get("items", [])
                            if i["source"].startswith("plugin ") and (i.get("runs_used") or i.get("rule"))})
        tips.append({"title": "Hide %d never-used skills and agents" % len(unused),
                     "why": "%s of the startup prompt, re-sent on each of the %d calls this phase (%s tokens read)."
                            % (fmt_tok(tok), calls, fmt_tok(tok * calls)),
                     "cmd": " ".join(x for x in (
                         "In run-ralph.sh, add %s to skillOverrides in RALPH_SETTINGS." % names if names else "",
                         "Set %s to false in enabledPlugins there." % ", ".join(plugins) if plugins else "",
                     ) if x) + " Then dry-run ralph once." if names or plugins else "",
                     "note": "Paste into Claude. CLAUDE.md asks for a dry run after any run-ralph.sh change."})
    b, r, m = led.get("build"), led.get("review"), led.get("merge")
    if b and m and m["runs"] >= max(2, 0.3 * b["runs"]):
        tips.append({"title": "The merge phase runs often (%d of %d issues)" % (m["runs"], b["runs"]),
                     "why": "A merge session starts only when the script could not merge: red CI, no PR, or a refused "
                            "merge. Fixing the usual cause saves a claude run per issue.",
                     "cmd": "awk -F'\\t' '$3==\"merge\"' logs/ralph-costs.tsv | tail -20",
                     "note": "Shell, in the repo: the issues that needed a merge session. Open their merge logs."})
    no_pr = merge_without_pr(log.ralph_home)
    if no_pr[0] >= 2:
        tips.append({"title": "%d of the last %d merge sessions had no PR to merge" % no_pr[:2],
                     "why": "Each one starts a claude run that can only report it is stuck (issues %s)." % ", ".join(no_pr[2]),
                     "cmd": "In run-ralph.sh, before starting the merge phase, check for an open PR on the issue's "
                            "branch; if there is none, skip the merge phase and print the progress file instead. "
                            "Then dry-run ralph once.",
                     "note": "Paste into Claude in this repo."})
    if b and r and r["runs"] >= 0.8 * b["runs"] and b["runs"] >= 3:
        tips.append({"title": "Most issues get a separate review phase",
                     "why": "Small diffs are reviewed inside build and skip the review phase. %d of %d builds still "
                            "needed one: smaller tickets would skip it." % (r["runs"], b["runs"]),
                     "cmd": "In CLAUDE.md under Planning, add: each ticket changes at most ~150 lines and 5 files, "
                            "so ralph can review it inside the build phase.",
                     "note": "Paste into Claude."})
    if b and b["turns"] > 30:
        tips.append({"title": "Builds take %d turns on average" % b["turns"],
                     "why": "Each turn re-reads the whole context. Average build: $%.2f, %d s." % (b["cost"], b["seconds"]),
                     "cmd": "In CLAUDE.md under Planning, add: split any ticket with more than 5 acceptance criteria.",
                     "note": "Paste into Claude: smaller tickets, fewer turns per build."})
    if len(log.sessions) > 1:
        tips.append({"title": "This phase restarted %d times" % (len(log.sessions) - 1),
                     "why": "Each restart reloads the startup prompt and the conversation so far. It happens when "
                            "Claude ends its turn early or runs something in the background.",
                     "cmd": "grep -n 'claude started\\|result' logs/issue-%s.%s.log | head" % (log.issue, log.phase),
                     "note": "Shell: see where it stopped. ralph/shared.md already says to run everything in the foreground."})
    ctx = st.get("context") or {}
    buckets = dict(ctx.get("buckets") or [])
    work = sum(v for k, v in buckets.items() if k != "startup") or 1
    if buckets.get("commands", 0) > 0.35 * work and buckets.get("commands", 0) > 5000:
        tips.append({"title": "Command output is %d%% of what this phase added" % (100 * buckets["commands"] / work),
                     "why": "Test runs and logs printed in full stay in the context for every later call.",
                     "cmd": "In ralph/shared.md under \"Keep context small\", add: pipe test and build output through "
                            "`| tail -40`; on failure re-run only the failing file.",
                     "note": "Paste into Claude, then dry-run ralph once."})
    return [x for x in tips if x["cmd"]]


def merge_without_pr(ralph_home, last=8):
    """(merge sessions with no PR, merge sessions looked at, issues) over the newest merge logs."""
    logs = sorted(glob.glob(os.path.join(ralph_home, "logs", "issue-*.merge.log")), key=os.path.getmtime)[-last:]
    hits = []
    for path in logs:
        try:
            with open(path, errors="replace") as f:
                tail = f.read()[-6000:]
        except OSError:
            continue
        if re.search(r"no (open )?PR|nothing to merge", tail, re.I):
            hits.append("#" + LOG_RE.search(path).group(1) if LOG_RE.search(path) else "?")
    return len(hits), len(logs), hits


def fmt_tok(n):
    return "%dk" % round(n / 1000) if n >= 1000 else str(round(n))


def issue_text(num, repo):
    """(title, body) of the issue, or empty strings when gh cannot tell."""
    try:
        out = subprocess.run(["gh", "issue", "view", num, "--json", "title,body"],
                             cwd=repo, capture_output=True, text=True, timeout=15)
        data = json.loads(out.stdout) if out.returncode == 0 else {}
    except (OSError, subprocess.SubprocessError, ValueError):
        data = {}
    return str(data.get("title", "")), str(data.get("body", ""))


def newest_log(logs_dir, since):
    best = None
    for path in glob.glob(os.path.join(logs_dir, "issue-*.log")):
        if not LOG_RE.search(path):
            continue
        try:
            m = os.path.getmtime(path)
        except OSError:
            continue
        if m >= since and (best is None or m > best[0]):
            best = (m, path)
    return best[1] if best else None


def started_at(pid):
    """When process pid started (epoch seconds), so a late start still finds its current log."""
    try:
        out = subprocess.run(["ps", "-o", "etime=", "-p", str(pid)], capture_output=True, text=True,
                             timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        out = ""
    m = re.match(r"(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$", out)
    if not m:
        return time.time() - 5
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return time.time() - (((d * 24 + h) * 60 + mi) * 60 + s) - 5


def proc_out(p):
    return {"model": p.model, "ctx_start": p.ctx_start, "ctx_now": p.ctx_now, "skills": p.skills,
            "last": p.last, "last_why": p.last_why, "context": p.context(),
            "calls": p.turns_seen, "out_tok": p.out_tok, "read_tok": p.read_tok}


STEP_NAMES_CACHE, LEDGER_CACHE = {}, {}


def to_state(log, history, terminal, alive, usage=None):
    """The panel's session state (same shape as ~/.claude/hooks/herdr-stats.py writes)."""
    st = {"session": "ralph-" + terminal, "terminal": terminal, "updated": time.time(),
          "state": "working" if alive else "idle", "events": []}
    if log is None:
        st["title"] = "ralph · waiting for the first phase"
        return st
    state = log.state()
    if not alive and state == "working":
        state = "error"
    title = "Issue #%s · %s" % (log.issue, log.phase)
    if log.done:
        title += " · $%.2f · %d turns" % (log.cost, log.turns)
    st.update({
        "title": title,
        "issue_title": log.issue_title,
        "goal": PHASE_GOAL.get(log.phase, ""),
        "state": state,
        "cwd": log.cwd,
        "events": [event_out(*e) for e in log.events],
        "phases": [h.out() for h in history],
        "current": log.out(),
        "step_names": STEP_NAMES_CACHE.setdefault(log.ralph_home, step_names(log.ralph_home)),
        "phase_steps": PHASE_STEPS,
        "progress": progress_file(log),
        "issue": log.issue,
        "phase": log.phase,
        "cost": log.cost,
        "phase_done": log.done,
    })
    main = log.sessions[-1] if log.sessions else None
    if main:
        st["started"] = log.sessions[0].started
        st.update(proc_out(main))
        st["tools"] = sum(p.tool_uses for p in log.sessions)
        st["calls"] = sum(p.turns_seen for p in log.sessions)
        st["out_tok"] = sum(p.out_tok for p in log.sessions)
        st["read_tok"] = sum(p.read_tok for p in log.sessions)
        st["runs"] = len(log.sessions)
        if main.loaded:
            st["loaded"] = {k: len(v) for k, v in main.loaded.items()}
        if log.fixed is not None:
            # A re-invoked run starts from the earlier run's conversation: only the first run's
            # start is the bare startup prompt.
            first = log.sessions[0].ctx_start or main.ctx_start
            st["fixed"] = log.fixed.out(first, main.turns_seen, log.used,
                                        usage.counts(log.path) if usage else {},
                                        (main.ctx_start or 0) - (first or 0))
    subs = list(log.subs.items())[-MAX_SUBS:]
    st["dropped_count"] = max(0, len(log.subs) - MAX_SUBS)
    st["subs"] = {}
    for tid, s in subs:
        sub = proc_out(s)
        sub.update({"kind": s.kind, "desc": s.label, "state": s.status, "tools": s.tool_uses,
                    "task": one_line(s.task, 400), "started": s.started, "finished": s.finished,
                    "events": [[time_, it.label, {"why": it.why, "tok": round(it.size())}]
                               for time_, it in s.events]})
        st["subs"][tid] = sub
    led = LEDGER_CACHE.get(log.ralph_home)
    if not led or time.time() - led[0] > 60:
        led = LEDGER_CACHE[log.ralph_home] = (time.time(), ledger(log.ralph_home))
    st["ledger"] = led[1]
    st["tips"] = ralph_tips(log, st, led[1])
    st["files"] = files_out(log, history)
    if log.limit_until and state == "blocked":
        st["last"] = "usage limit, resets %s" % time.strftime("%H:%M", time.localtime(log.limit_until))
    return st


def files_out(log, history):
    """Files this issue's phases wrote, newest first, each with the phase that last touched it."""
    out = {}
    for h in [x for x in history if x.issue == log.issue] + [log]:
        for path, f in h.files.items():
            o = out.setdefault(path, dict(f, edits=0))
            o["edits"] += f["edits"]
            o["at"], o["phase"] = f["at"], h.phase
    return sorted(out.values(), key=lambda f: -f["at"])[:200]


def write_state(path, st):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(st, f)
    os.replace(tmp, path)


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    logs_dir, loop_pid = sys.argv[1], int(sys.argv[2])
    terminal = re.sub(r"[^\w-]", "", sys.argv[3])
    os.makedirs(STATE_DIR, exist_ok=True)
    path = os.path.join(STATE_DIR, "ralph-%s.json" % terminal)
    since = started_at(loop_pid)
    usage = History(logs_dir)
    usage.start()
    log, history, alive = None, [], True
    try:
        while alive:
            newest = newest_log(logs_dir, since)
            if newest and (log is None or newest != log.path):
                if log is not None:
                    history.append(log)
                log = PhaseLog(newest)
            if log:
                log.read()
            try:
                os.kill(loop_pid, 0)
            except OSError:
                alive = False
            write_state(path, to_state(log, history, terminal, alive, usage))
            if alive:
                time.sleep(1)
    except KeyboardInterrupt:
        write_state(path, to_state(log, history, terminal, False, usage))


if __name__ == "__main__":
    main()
