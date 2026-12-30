"""Interleaved old/new join permit fixtures on one runner.

usage: pairs.py NEW_TREE OLD_TREE PAIRS LATENESS_PAIRS SEED
One JSON line per arm on stdout, prefixed DATA.
"""
import json, random, subprocess, sys, time

new, old, pairs, late, seed = *sys.argv[1:3], *map(int, sys.argv[3:6])
TESTS = [
    "JoinHashLimitTests.test_the_launcher_hands_the_override_to_the_join_permit",
    "JoinPermitHashTests.test_a_join_permit_at_the_ceiling_still_answers_inside_the_client_timeout",
]
rng = random.Random(seed)
say = lambda **row: print("DATA " + json.dumps(row), flush=True)


def old_wait():
    time.sleep(0.3)
    time.sleep(0.3)


def new_wait():
    deadline = time.monotonic()
    for _ in range(2):
        deadline += 0.3
        while (remaining := deadline - time.monotonic()) > 0:
            time.sleep(min(remaining, 0.02))


for pair in range(late):
    arms = [("old", old_wait), ("new", new_wait)]
    rng.shuffle(arms)
    for order, (arm, wait) in enumerate(arms):
        start = time.monotonic()
        wait()
        say(kind="late", pair=pair, order=order, arm=arm,
            ms=round((time.monotonic() - start - 0.6) * 1000, 3))

for pair in range(pairs):
    arms = [("old", old), ("new", new)]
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
