"""Print the measurement workflow. The run list is shuffled once, seed 1218."""
import random
runs = [dict(tree="head", os="macos-15", rep=r) for r in range(1, 11)]
runs += [dict(tree="head", os="ubuntu-24.04", rep=r) for r in range(1, 4)]
runs += [dict(tree=t, os=o, rep=r) for t in ("mktemp", "resolve", "proc")
         for o in ("macos-15", "ubuntu-24.04") for r in range(1, 4)]
random.Random(1218).shuffle(runs)
rows = "\n".join(f"          - {{tree: {r['tree']}, os: {r['os']}, rep: {r['rep']}}}" for r in runs)
print(f"""name: measure script suites
on:
  push:
    branches: [fix/project-thread-vbi2rt]
permissions:
  contents: read
env:
  MEASURED: 44717be0709bac177b34c14cf34b8af9c7ac78ca
jobs:
  suites:
    name: suites ${{{{ matrix.tree }}}} ${{{{ matrix.os }}}} ${{{{ matrix.rep }}}}
    strategy:
      fail-fast: false
      matrix:
        include:
{rows}
    runs-on: ${{{{ matrix.os }}}}
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{{{ env.MEASURED }}}}
          persist-credentials: false
      - name: Install node dependencies
        run: npm ci --ignore-scripts --no-audit --no-fund
      - name: Undo one macOS fix
        if: matrix.tree != 'head'
        run: |
          git fetch --no-tags --depth=1 origin "$GITHUB_SHA"
          git show "FETCH_HEAD:patches/${{{{ matrix.tree }}}}.patch" | git apply
          git diff --stat
      - name: Run the macOS script suites
        timeout-minutes: 10
        run: |
          command -v timeout || command -v gtimeout || brew install coreutils
          command -v timeout || command -v gtimeout
          sw_vers || true; uname -a; python3 --version; git rev-parse HEAD
          red=0
          run() {{ python3 scripts/run-python-tests.py "$@" || red=1; }}
          run tests/test_fetch_gate_note.py
          run --processes --jobs 1 tests/test_interview_run_budget.py
          run tests/test_interactive_review_hook.py
          exit "$red"
  pairs:
    name: pairs ${{{{ matrix.block }}}}
    strategy:
      fail-fast: false
      matrix:
        block: [1, 2, 3, 4, 5, 6, 7, 8]
    runs-on: macos-15
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{{{ env.MEASURED }}}}
          persist-credentials: false
      - name: Run the old and new fixtures in pairs
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          git fetch --no-tags --depth=1 origin "$GITHUB_SHA"
          git show FETCH_HEAD:pairs.py > "$RUNNER_TEMP/pairs.py"
          git show FETCH_HEAD:patches/sleep.patch > "$RUNNER_TEMP/sleep.patch"
          cp -R . "$RUNNER_TEMP/old"
          (cd "$RUNNER_TEMP/old" && git apply "$RUNNER_TEMP/sleep.patch" && git diff --stat)
          sysctl -n machdep.cpu.brand_string hw.ncpu; python3 --version
          python3 "$RUNNER_TEMP/pairs.py" "$PWD" "$RUNNER_TEMP/old" 40 60 "${{{{ matrix.block }}}}"
""")
