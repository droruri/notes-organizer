#!/usr/bin/env python3
"""A shawarma spit that turns while any herdr (hc) agent is working.

Polls `hc ls` and spins while at least one terminal running a coding agent reports status
"working". Run it in its own herdr terminal:

    hc run --bg --name shawarma --no-notify python3 scripts/shawarma.py
"""
import json
import subprocess
import sys
import time

MEAT = "▓▒░▒"
CONE = (8, 8, 8, 6, 6, 4, 2)
FRAME_SECONDS = 0.25
POLL_SECONDS = 1.0


def working_agents():
    """Terminals whose agent is working, or None when hc can't be read."""
    try:
        out = subprocess.run(["hc", "ls"], capture_output=True, text=True, timeout=5).stdout
        terminals = json.loads(out).get("terminals")
    except (OSError, subprocess.TimeoutExpired, ValueError, AttributeError):
        return None
    if not isinstance(terminals, list):
        return None
    return [t for t in terminals
            if isinstance(t, dict) and t.get("agent") and t.get("status") == "working"]


def spit(tick):
    rows = ["    ══╦══"]
    for w in CONE:
        meat = "".join(MEAT[(i + tick) % len(MEAT)] for i in range(w))
        rows.append(" " * ((10 - w) // 2) + "(" + meat + ")")
    rows += ["      ║", "    ══╩══"]
    return rows


def render(tick, agents):
    lines = spit(tick)
    if agents is None:
        lines.append("can't read hc ls")
    elif agents:
        lines.append("spinning… %d agent%s working" % (len(agents), "" if len(agents) == 1 else "s"))
        lines += ["  %s %s · %s" % (t.get("address", "?"), t.get("agent"), t.get("where", ""))
                  for t in agents]
    else:
        lines.append("idle")
    return "\n".join(lines)


def main():
    tick, agents, polled = 0, None, 0.0
    last = None
    while True:
        now = time.monotonic()
        if now - polled >= POLL_SECONDS:
            agents, polled = working_agents(), now
        if agents:
            tick += 1
        frame = render(tick, agents)
        if frame != last:
            sys.stdout.write("\x1b[H\x1b[2J" + frame + "\n")
            sys.stdout.flush()
            last = frame
        time.sleep(FRAME_SECONDS)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
