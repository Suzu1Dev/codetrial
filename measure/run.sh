#!/bin/bash
# usage: run.sh REPO PYTHON EXTRA_HEAD_RUNS PAIRS OUT
repo=$1 py=$2 extra=$3 pairs=$4 out=$5
mkdir -p "$out"
H=1ad5beed6927204192d73143cd03efd5cb0c1821
for t in head mktemp resolve proc old; do
    d=$out/tree-$t
    [ -d "$d" ] && continue
    git -C "$repo" worktree add -q --detach "$d" $([ $t = old ] && echo 44717be0 || echo $H) || exit 1
    cp -R "$repo/node_modules" "$d/"
    case $t in head) ;; old) git -C "$repo" show 491df4e6:patches/sleep.patch | git -C "$d" apply || exit 1 ;;
    *) git -C "$repo" show "491df4e6:patches/$t.patch" | git -C "$d" apply || exit 1 ;; esac
done
for r in $(
    $py - "$extra" << 'P'
import random,sys
runs=[f"{t}-{i}" for t in("head","mktemp","resolve","proc") for i in(1,2,3)]+[f"head-{i}" for i in range(4,4+int(sys.argv[1]))]
random.Random(1218).shuffle(runs); print(*runs)
P
); do
    red=0
    began=$(date +%s)
    cd "$out/tree-${r%-*}"
    : > "$out/$r.txt"
    for a in tests/test_fetch_gate_note.py "--processes --jobs 1 tests/test_interview_run_budget.py" tests/test_interactive_review_hook.py; do
        $py scripts/run-python-tests.py $a >> "$out/$r.txt" 2>&1 || red=1
    done
    echo "$r $red $(($(date +%s) - began))" | tee -a "$out/results.txt"
done
[ "$pairs" = 0 ] && exit 0
git -C "$repo" show 491df4e6:pairs.py > "$out/pairs.py"
$py "$out/pairs.py" "$out/tree-head" "$out/tree-old" "$pairs" 0 2 > "$out/pairs.txt" 2>&1
echo "pairs exit $?"
