#!/usr/bin/env python3
"""Queue supervisor (.github/workflows/queue-supervisor.yml, every 15 min and after each lane).

Keeps night-queue/lanes/ moving without anyone waking up:
- dispatches queue-lane.yml for every brief without an active run (MAX_PARALLEL at once),
  honoring `ENGINE:` and `AFTER:` lines in the brief;
- uses Cursor for every brief while night-queue/state/claude-limited-until is in the future;
- after a failed attempt retries with the other engine; after MAX_ATTEMPTS moves the
  brief to night-queue/failed/ and goes on;
- cancels a lane run older than STALL_MINUTES and counts it as a failed attempt;
- moves leftovers from pending/ into lanes/ once no night-queue run is active;
- pings the "queue finished" webhook once, when nothing is left and nothing runs.
DRY_RUN=true only prints decisions.
"""
import hashlib, hmac, json, os, re, subprocess, time, urllib.request
from datetime import datetime
from pathlib import Path

Q = Path("night-queue")
LANES, PENDING, DONE, FAILED, STATE = (Q / d for d in ("lanes", "pending", "done", "failed", "state"))
LIMIT_FILE = STATE / "claude-limited-until"
PING_FLAG = STATE / "finished-pinged"
DRY = os.environ.get("DRY_RUN", "false").lower() in ("1", "true", "yes")
MAX_PARALLEL = int(os.environ.get("MAX_PARALLEL", "4"))
STALL_MIN = int(os.environ.get("STALL_MINUTES", "120"))
MAX_ATTEMPTS = int(os.environ.get("MAX_ATTEMPTS", "3"))
DISPATCH_GRACE_MIN = 15
LANE_NOTE = (
    "PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest "
    "origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; "
    "pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique "
    "email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if "
    "green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs."
)
NOW = time.time()
log = []


def say(msg):
    print(msg)
    log.append(msg)


def sh(*args, check=True):
    return subprocess.run(args, check=check, capture_output=True, text=True).stdout


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def briefs(d):
    return sorted(p.stem for p in d.glob("*.md")) if d.exists() else []


def active_runs(workflow):
    runs = json.loads(sh("gh", "run", "list", "--workflow", workflow, "-L", "60",
                         "--json", "databaseId,status,displayTitle,createdAt"))
    return [r for r in runs if r["status"] != "completed"]


def read_state(name):
    try:
        return json.loads((STATE / f"{name}.json").read_text())
    except (OSError, ValueError):
        return {"attempts": 0}


def write_state(name, st):
    st["updated"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    if not DRY:
        STATE.mkdir(parents=True, exist_ok=True)
        (STATE / f"{name}.json").write_text(json.dumps(st, indent=1) + "\n")


def brief_field(name, field):
    m = re.search(rf"^{field}:\s*(.+)$", (LANES / f"{name}.md").read_text(), re.M | re.I)
    return m.group(1).strip() if m else ""


def claude_limited_until():
    try:
        return int(LIMIT_FILE.read_text().split()[0])
    except (OSError, ValueError, IndexError):
        return 0


def move(src, dst, text=None):
    say(f"move {src} -> {dst}")
    if DRY:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text if text is not None else src.read_text())
    src.unlink()


def main():
    lane_runs = active_runs("queue-lane.yml")
    night_runs = active_runs("night-queue.yml")
    states = {p.stem: read_state(p.stem) for p in STATE.glob("*.json")} if STATE.exists() else {}

    # Which brief each active lane run is working on (run-name "Lane <brief> (...)", else state run_id).
    busy = {}
    for r in lane_runs:
        m = re.match(r"Lane (\S+)", r["displayTitle"])
        name = m.group(1) if m else next((n for n, s in states.items() if str(s.get("run_id")) == str(r["databaseId"])), None)
        if name:
            busy[name] = r
        say(f"active lane run {r['databaseId']} ({r['status']}): {name or 'unknown brief'}")
    for r in night_runs:
        say(f"active night-queue run {r['databaseId']} ({r['status']})")

    # Stall guard.
    for r in list(lane_runs):
        age = (NOW - ts(r["createdAt"])) / 60
        if age > STALL_MIN:
            name = next((n for n, b in busy.items() if b is r), None)
            say(f"stall: run {r['databaseId']} ({name}) is {age:.0f} min old > {STALL_MIN}; cancelling")
            if not DRY:
                sh("gh", "run", "cancel", str(r["databaseId"]), check=False)
            lane_runs.remove(r)
            if name:
                busy.pop(name)
                st = states.get(name) or read_state(name)
                st.update(status="failed", reason=f"stalled ({age:.0f} min), cancelled by supervisor")
                states[name] = st
                write_state(name, st)

    # Reconcile states whose run ended without the lane recording a result (crash, cancel, job timeout).
    for name, st in states.items():
        if name in busy:
            continue
        if st.get("status") == "running":
            if (DONE / f"{name}.md").exists():
                st.update(status="done")
            else:
                concl = sh("gh", "api", f"repos/{{owner}}/{{repo}}/actions/runs/{st.get('run_id')}", "--jq", ".conclusion", check=False).strip()
                st.update(status="failed", reason=f"run {st.get('run_id')} ended ({concl or 'unknown'}) without a result")
            say(f"reconcile {name}: {st['status']} {st.get('reason', '')}")
            write_state(name, st)
        elif st.get("status") == "dispatched" and NOW - st.get("dispatched_at", 0) < DISPATCH_GRACE_MIN * 60:
            busy[name] = None  # just dispatched; its run may not be listed yet

    # Leftovers of the main night queue.
    if not night_runs:
        for name in briefs(PENDING):
            src = PENDING / f"{name}.md"
            if (DONE / f"{name}.md").exists() or (LANES / f"{name}.md").exists():
                say(f"pending/{name} already done or in lanes; removing duplicate")
                if not DRY:
                    src.unlink()
                continue
            lines = src.read_text().split("\n", 1)
            text = lines[0] + "\n" + LANE_NOTE + "\n" + (lines[1] if len(lines) > 1 else "")
            move(src, LANES / f"{name}.md", text)
    pending_left = briefs(PENDING) if (night_runs or DRY) else []

    # Give up after MAX_ATTEMPTS.
    gave_up = set()
    for name in briefs(LANES):
        st = states.get(name) or read_state(name)
        too_many_dispatches = st.get("dispatches", 0) >= 2 * MAX_ATTEMPTS  # lane never got to start
        if name not in busy and (st.get("status") == "failed" and st.get("attempts", 0) >= MAX_ATTEMPTS or too_many_dispatches):
            src = LANES / f"{name}.md"
            move(src, FAILED / f"{name}.md", src.read_text() if DRY else src.read_text() +
                 f"\n\n---\n## Gave up after {st.get('attempts', 0)} attempts ({st.get('dispatches', 0)} dispatches)\nLast: {st.get('engine')} - {st.get('reason')}\n")
            st["status"] = "gave-up"
            write_state(name, st)
            gave_up.add(name)

    limited = claude_limited_until() > NOW
    if limited:
        say(f"Claude limited until {time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(claude_limited_until()))}: Cursor for every brief")

    lanes = [n for n in briefs(LANES) if n not in gave_up]
    running = len(lane_runs) + sum(1 for v in busy.values() if v is None)
    for name in lanes:
        if name in busy:
            say(f"{name}: already running")
            continue
        if running >= MAX_PARALLEL:
            say(f"{name}: waiting for a free lane ({running}/{MAX_PARALLEL})")
            continue
        after = brief_field(name, "AFTER")
        if after.upper() == "ALL":
            others = [n for n in lanes if n != name] + pending_left
            if others or night_runs or busy:
                say(f"{name}: waits for ALL (left: {', '.join(others) or '-'}; active runs: {len(busy) + len(night_runs)})")
                continue
        elif after:
            deps = [d for d in re.split(r"[,\s]+", after) if d]
            missing = [d for d in deps if not (DONE / f"{d}.md").exists() and not (FAILED / f"{d}.md").exists()]
            if missing:
                say(f"{name}: waits for {', '.join(missing)}")
                continue
        st = states.get(name) or read_state(name)
        engine = (brief_field(name, "ENGINE") or "claude").lower()
        if st.get("status") == "failed" and st.get("engine"):
            engine = "cursor" if st["engine"] == "claude" else "claude"
        if limited:
            engine = "cursor"
        say(f"dispatch {name} with {engine} (attempt {st.get('attempts', 0) + 1})")
        if not DRY:
            sh("gh", "workflow", "run", "queue-lane.yml", "--ref", "main", "-f", f"brief={name}", "-f", f"engine={engine}")
        st.update(status="dispatched", dispatched_at=NOW, next_engine=engine, dispatches=st.get("dispatches", 0) + 1)
        write_state(name, st)
        busy[name] = None
        running += 1

    # One "queue finished" ping when nothing is left and nothing runs.
    finished = not briefs(LANES) and not briefs(PENDING) and not night_runs and not lane_runs and not busy
    if finished and not PING_FLAG.exists():
        failed = briefs(FAILED)
        say(f"all finished; pinging webhook (failed: {', '.join(failed) or 'none'})")
        if not DRY:
            ping(failed)
            STATE.mkdir(parents=True, exist_ok=True)
            PING_FLAG.write_text(time.strftime("%Y-%m-%dT%H:%M:%SZ\n", time.gmtime()))
    elif not finished and PING_FLAG.exists():
        say("work exists again; clearing the finished flag")
        if not DRY:
            PING_FLAG.unlink()

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as f:
            f.write("## Queue supervisor" + (" (dry run)" if DRY else "") + "\n" + "\n".join(f"- {l}" for l in log) + "\n")
    if not DRY:
        commit()


def ping(failed):
    url, secret = os.environ.get("QUEUE_WEBHOOK_URL"), os.environ.get("QUEUE_WEBHOOK_SECRET", "")
    if not url:
        return
    body = json.dumps({"run_id": os.environ.get("GITHUB_RUN_ID", ""), "status": "success" if not failed else "failure",
                       "event": "all-finished", "failed": failed}, separators=(",", ":"))
    t = str(int(time.time()))
    sig = hmac.new(secret.encode(), f"{t}.{body}".encode(), hashlib.sha256).hexdigest()
    req = urllib.request.Request(url, data=body.encode(), method="POST", headers={
        "Content-Type": "application/json", "X-Queue-Signature": f"t={t},v1={sig}"})
    try:
        print("webhook", urllib.request.urlopen(req, timeout=20).status)
    except Exception as e:  # a failed ping must not fail the supervisor
        print("webhook failed:", type(e).__name__)


def commit():
    git = ["git", "-c", "user.name=k4vwm25nw7-code", "-c", "user.email=k4vwm25nw7@private.icloud.com"]
    sh("git", "add", "-A", str(Q))
    if not sh("git", "status", "--porcelain", str(Q)).strip():
        return
    sh(*git, "commit", "-q", "-m", "Queue supervisor: " + "; ".join(l for l in log if l.startswith(("dispatch", "move", "stall", "reconcile", "all finished")))[:200] or "state")
    for _ in range(6):
        if subprocess.run(["git", "push", "-q", "origin", "HEAD:main"]).returncode == 0:
            return
        if subprocess.run([*git, "pull", "-q", "--rebase", "origin", "main"]).returncode != 0:
            subprocess.run(["git", "rebase", "--abort"])
            print("warning: rebase conflict; the next supervisor run redoes these changes")
            return
        time.sleep(3)
    print("warning: could not push supervisor state")


if __name__ == "__main__":
    main()
