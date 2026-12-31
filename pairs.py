"""Interleaved versions of the join permit tests on one runner.

usage: pairs.py ROOT BLOCKS SEED   (ROOT holds old, head and draft trees)
One JSON line per arm on stdout, prefixed DATA.
"""
import json, random, subprocess, sys, time

root, blocks, seed = sys.argv[1], *map(int, sys.argv[2:4])
TREES = {arm: f"{root}/{arm}" for arm in ("old", "head", "draft")}
TESTS = [
    "JoinHashLimitTests.test_the_launcher_hands_the_override_to_the_join_permit",
    "JoinPermitHashTests.test_a_join_permit_at_the_ceiling_still_answers_inside_the_client_timeout",
]
rng = random.Random(seed)
say = lambda **row: print("DATA " + json.dumps(row), flush=True)


for pair in range(blocks):
    arms = list(TREES.items())
    rng.shuffle(arms)
    for order, (arm, tree) in enumerate(arms):
        start = time.monotonic()
        failed = []
        for test in TESTS:
            done = subprocess.run(
                [sys.executable, "test_interview_run_budget.py", test],
                cwd=tree + "/tests", capture_output=True, text=True)
            if "Ran 1 test" not in done.stderr or "_FailedTest" in done.stderr:
                sys.exit("did not run: " + done.stderr[-2000:])
            if done.returncode:
                failed.append(test.split(".")[1])
                print(done.stderr[-1500:], flush=True)
        say(kind="join", pair=pair, order=order, arm=arm, failed=failed,
            s=round(time.monotonic() - start, 2))
