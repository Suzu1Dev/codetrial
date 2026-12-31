# Second measurement plan: draft answering the 2026-12-31 review

Written 2026-12-31 before any run below. Not posted on the issue, so results
are exploratory. The first plan and its results were already known.
Measured code: 44717be0 plus patches/draft.patch, tree b690722c69af1a3051a5bc50acda7bdbb77a7712.

A. Main endpoint, repeated on the draft: the job's three commands on the draft,
   and on the draft with one macOS fix undone (mktemp, resolve, proc). macos-15:
   7 unmodified runs, 3 per undone fix. ubuntu-24.04: 3 per tree. Exact counts.
B. Job time of the 7 unmodified macOS runs, queue excluded.
C. Join permit tests. A block runs the two tests in a fresh process per
   version, random order: old (sleeps on main), head (44717be0), draft.
   8 macos-15 jobs of 40 blocks = 320 blocks. An arm fails if either test
   fails. Jobs are the independent unit: one-sided exact sign-flip test on the
   8 per-job differences for old - draft and head - draft, Holm over the two.
   With 8 jobs the smallest p is 0.0039, 0.0078 after Holm. The exact McNemar
   result on blocks is secondary. If the draft never fails, the Wilson upper
   bound for 0 of 320 is 1.2%.
D. The 27 faults in check.yml again, plus the install step losing its limit.

max-parallel keeps few macOS jobs queued at once, because queued jobs were
lost last time. Fixed counts. A job without a runner counts as lost; lost jobs
are queued once more, and both queues are reported.

Note, 2026-12-31 04:32 UTC: the push of 9f9a9f17 started no workflow run, so
this commit starts the same jobs. No result had been seen.
