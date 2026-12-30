# Measurement plan for the macOS script suites

Written 2026-12-30 (UTC), before any run below was started. Not posted on the
issue, and written after the change itself, so every result is exploratory.
Measured code: 44717be0. Runners: GitHub-hosted, in Suzu1Dev/codetrial.

A. Fault detection (main endpoint). Trees: the head, and the head with one of
   the three macOS fixes of the earlier change undone (mktemp, resolve, proc).
   A run is the three commands of the job on one tree. It is red when any
   command exits non-zero. 3 runs per undone fix and OS (macos-15,
   ubuntu-24.04), 3 for the head on Ubuntu, 10 for the head on macOS.
   Three hand-picked faults: exact counts, no test.
B. Job time. The 10 head runs on macOS: from job start to job end, and the
   suite step alone. Median, range and an order-statistic interval.
   n = 10 is too small for p95.
C. Join permit fixtures, old sleep against new deadline. A pair is the two
   tests that can fail on a late wake, once per arm, each in a fresh process,
   order random inside the pair. 8 macos-15 jobs of 40 pairs = 320 pairs.
   An arm fails when either test fails. Exact McNemar, one-sided (old fails
   more), alpha 0.05. Five one-way discordant pairs are needed for p < 0.05,
   which has 80% probability at an old failure rate of about 2.1% if the new
   one never fails.
   Pairs share a runner, so counts per job and a job-level sign-flip test are
   reported beside it.
D. Lateness. In the same 8 jobs, 60 pairs of a simulated 0.6 s hash, old
   (two 0.3 s sleeps) against new, random order: milliseconds past 0.6 s.
   The margin is 100 ms. Per-job median and p95 first, then a one-sided
   sign-flip test on the 8 per-job median differences. Holm over C and D.
E. Path filter. (1) Replay the plan step's file list over every pull request
   merged to main in the 200 merges before the base: share that starts the job.
   (2) Trace the repository files the three suites open on Linux: which are
   outside the filter.
F. Upstream availability: every macos-scripts job on the pull request, with
   those that never got a runner counted, not dropped.

Fixed counts, no added runs. A job lost to infrastructure is counted as
missing and is not replaced.

## Deviation, 2026-12-30 14:55 UTC, after the first queue finished

GitHub never assigned a macOS runner to 14 of the 27 macOS jobs, among them
all three runs with `resolve` undone. The plan said lost jobs are not replaced.
The main endpoint then has no result for that fix, so the 11 lost suite jobs
are queued once more, unchanged. The three lost pair jobs are not: C and D stay
at 5 jobs, 200 and 300 pairs. Results of the first queue were already seen.
All 14 stay counted as lost.
G was added after the plan: 27 hand-made faults in check.yml, one at a time,
against the workflow tests.
