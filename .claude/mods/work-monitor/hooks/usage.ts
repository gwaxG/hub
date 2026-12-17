import type { EngineInterface } from 'claude-code'

import type { Usage } from '../types'

// Sums the usage recorded in the transcripts changed during the last 5 hours; each message id counts once.
// A transcript is named by its desktop session title, else by its worktree name.
// Weighted by price: cache reads 0.1, cache writes 1.25, output 5 times an input token.
const SCAN_PY = String.raw`
import glob, json, os, sys, time
from datetime import datetime
root, records, now = sys.argv[1], sys.argv[2], time.time()
HOUR, WINDOW, BIGGEST = 3600, 5 * 3600, 10
WEIGHTS = {"input_tokens": 1, "cache_creation_input_tokens": 1.25, "cache_read_input_tokens": 0.1, "output_tokens": 5}
def source(folder):
    if "claude-mem-observer" in folder: return "claude-mem observer"
    return folder.split("-claude-worktrees-")[-1].strip("-")
def titles():
    found = {}
    for path in glob.glob(os.path.join(records, "*", "*", "local_*.json")):
        if os.path.getmtime(path) < now - WINDOW: continue
        try: record = json.load(open(path))
        except ValueError: continue
        for key in ("cliSessionId", "lastAssistantCliSessionId"):
            if record.get(key) and record.get("title"): found[record[key]] = record["title"]
    return found
title = titles()
hour, window, seen = {}, {}, set()
for folder, _, files in os.walk(root):
    parts = os.path.relpath(folder, root).split(os.sep)
    for file in files:
        path = os.path.join(folder, file)
        if not file.endswith(".jsonl") or os.path.getmtime(path) < now - WINDOW: continue
        session = parts[1] if len(parts) > 1 else file[:-len(".jsonl")]
        name = title.get(session) or source(parts[0])
        with open(path, errors="ignore") as lines:
            for line in lines:
                if '"usage"' not in line: continue
                try: entry = json.loads(line)
                except ValueError: continue
                message = entry.get("message") or {}
                usage, mid, stamp = message.get("usage"), message.get("id"), entry.get("timestamp")
                if not usage or not mid or not stamp or mid in seen: continue
                age = now - datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp()
                if age > WINDOW: continue
                seen.add(mid)
                tokens = sum((usage.get(k) or 0) * w for k, w in WEIGHTS.items())
                window[name] = window.get(name, 0) + tokens
                if age <= HOUR: hour[name] = hour.get(name, 0) + tokens
names = sorted(window, key=window.get, reverse=True)
row = lambda name, group: {"name": name, "hour": round(sum(hour.get(n, 0) for n in group)), "window": round(sum(window[n] for n in group))}
others = names[BIGGEST:]
print(json.dumps({"hour": round(sum(hour.values())), "window": round(sum(window.values())),
                  "biggest": [row(n, [n]) for n in names[:BIGGEST]],
                  "others": row(str(len(others)) + " other sessions", others) if others else None}))
`

/** Tokens used on this machine in the last hour and the last 5 hours, read from the local transcripts. */
export async function fetchUsage($: EngineInterface): Promise<Usage> {
  const home = await $.env.get('HOME')
  const folders = [`${home}/.claude/projects`, `${home}/.config/Claude/claude-code-sessions`]
  const run = await $.process.run(['python3', '-c', SCAN_PY, ...folders], { timeoutMs: 60_000 })
  if (run.exitCode !== 0) throw new Error(`usage scan failed: ${run.stderr.trim().split('\n').pop()}`)
  return JSON.parse(run.stdout) as Usage
}
