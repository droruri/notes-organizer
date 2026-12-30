#!/usr/bin/env python3
"""Masks secret values in ralph output, so a command that prints its environment can't leave a
credential in logs/ (or in the log artifact that ralph.yml uploads).

  <command> | scripts/ralph-redact.py          filter stdin to stdout, line by line
  scripts/ralph-redact.py --in-place FILE...   rewrite files that hold a secret; prints their names

Secrets are the .env entries of this checkout, and the same names in the environment, whose name
ends in TOKEN, SECRET, PASSWORD or _KEY, plus DATABASE_URL when it isn't a local database.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SECRET_NAME = re.compile(r"(TOKEN|SECRET|PASSWORD|_KEY)$")
LOCAL_DB = re.compile(r"@(127\.0\.0\.1|localhost)[:/]")
MIN_LENGTH = 8


def env_file_entries():
    try:
        with open(os.path.join(ROOT, ".env"), errors="replace") as f:
            for line in f:
                m = re.match(r"\s*(?:export\s+)?([A-Za-z_]\w*)=(.*)", line)
                if m:
                    value = m[2].strip()
                    quoted = re.match(r"(['\"])(.*?)\1", value)
                    yield m[1], quoted[2] if quoted else re.sub(r"\s+#.*", "", value)
    except FileNotFoundError:
        pass


def replacements():
    out = {}
    for name, value in [*env_file_entries(), *os.environ.items()]:
        is_secret = SECRET_NAME.search(name) or (name == "DATABASE_URL" and not LOCAL_DB.search(value))
        if is_secret and len(value) >= MIN_LENGTH:
            for form in (value, json.dumps(value)[1:-1]):  # the logs are JSON lines
                out[form] = f"[redacted {name}]"
    # Longest first, so a secret that contains another one is masked whole.
    return sorted(out.items(), key=lambda kv: -len(kv[0]))


def redact(text, pairs):
    for value, mask in pairs:
        text = text.replace(value, mask)
    return text


def main():
    pairs = replacements()
    if sys.argv[1:2] == ["--in-place"]:
        for path in sys.argv[2:]:
            with open(path, encoding="utf-8", errors="surrogateescape", newline="") as f:
                before = f.read()
            after = redact(before, pairs)
            if after != before:
                stat = os.stat(path)
                with open(path, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
                    f.write(after)
                os.utime(path, (stat.st_atime, stat.st_mtime))  # log age is read from mtime
                print(path)
        return
    sys.stdin.reconfigure(encoding="utf-8", errors="surrogateescape", newline="")
    sys.stdout.reconfigure(encoding="utf-8", errors="surrogateescape", newline="")
    for line in sys.stdin:
        sys.stdout.write(redact(line, pairs))
        sys.stdout.flush()


if __name__ == "__main__":
    main()
