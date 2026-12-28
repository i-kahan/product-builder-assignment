#!/bin/bash
# Create the submission zip from the last commit.
#   scripts/make_zip.sh [output.zip]     default: ../<folder name>.zip
# Only committed files go in, so everything in .gitignore stays out. Stops if work is
# uncommitted or if an ignored file (such as .env) was committed by mistake.
set -euo pipefail

caller="$PWD"
cd "$(dirname "$0")/.."
root="$(git rev-parse --show-toplevel)"
cd "$root"
name="$(basename "$root")"

out="${1:-$(dirname "$root")/$name.zip}"
[[ "$out" == /* ]] || out="$caller/$out"

dirty="$(git status --porcelain)"
if [[ -n "$dirty" ]]; then
  printf 'Stopped: these changes are not committed and would be missing or outdated:\n%s\n' "$dirty" >&2
  exit 1
fi

ignored="$(git ls-files --cached --ignored --exclude-standard)"
if [[ -n "$ignored" ]]; then
  printf 'Stopped: these files are ignored but committed. Run "git rm --cached" on them:\n%s\n' "$ignored" >&2
  exit 1
fi

git archive --format=zip --prefix="$name/" -o "$out" HEAD
unzip -tq "$out"
unzip -Z1 "$out"
echo "Created $out ($(du -h "$out" | cut -f1 | tr -d ' '))"
