# Measurement of 1ad5beed on two machines of my own

Written 2027-01-01 before the runs below. Earlier results were known (the first
measurement of 44717be0, 100 pairs and single suite runs on this Mac), so every
result is exploratory. Hosted runners are not available in my fork today.

Machines: Apple M3 Pro, macOS 27.3, Python 3.15.2, and an Intel i5-12600K,
Ubuntu 26.04. One run at a time on each.

A. Fault detection (main endpoint). Trees: 1ad5beed (head), and the same with
   one macOS fix of #931 undone (mktemp, resolve, proc). A run is the three
   commands of the macOS job. It is red when any command fails. 3 runs of each
   tree on each machine, and 4 more of head on the Mac. Random order, seed 1218.
   Exact counts on chosen faults, no test.
B. Any red head run is reported with its output.
C. Join permit tests, the sleeps on main (old) against 1ad5beed (new): 200 new
   pairs on the Mac, pairs.py of 491df4e6, seed 2. Exact McNemar, one-sided,
   alpha 0.05, one comparison. Wilson intervals. One machine, so the intervals
   describe that machine only.

No run is dropped or repeated.
