#!/bin/bash
# Assignment clock.
#   clock.sh start [HH:MM]   start now, or at the time the email was sent
#   clock.sh                 show elapsed time and phase
#   clock.sh hook EVENT      used by .claude/settings.json to keep the agent on time
set -euo pipefail

state="$(cd "$(dirname "$0")/.." && pwd)/.assignment_clock"

if [[ "${1:-}" == "start" ]]; then
  begin=$(date +%s)
  if [[ -n "${2:-}" ]]; then
    begin=$(date -j -f "%Y-%m-%d %H:%M:%S" "$(date +%F) $2:00" +%s)
  fi
  mkdir -p "$state"
  echo "$begin" > "$state/start"
  rm -f "$state/phase"
fi

if [[ ! -f "$state/start" ]]; then
  [[ "${1:-}" == "hook" ]] || echo "Clock not started. Run: scripts/clock.sh start [HH:MM]"
  exit 0
fi

min=$(( ($(date +%s) - $(cat "$state/start")) / 60 ))
if   (( min < 9 )); then phase="Brainstorm with Ilan. Directions to him by minute 3, one chosen by minute 9."
elif (( min < 12 )); then phase="Plan. Ilan approves PLAN.md by minute 12."
elif (( min < 25 )); then phase="Working slice. The core flow must run end to end by minute 25."
elif (( min < 32 )); then phase="MVP. Finish, test and commit every P0, in sequence. Extras may start only after that commit."
elif (( min < 40 )); then phase="Extras. Only if the MVP is committed: P1s in parallel, merged by minute 40."
elif (( min < 43 )); then phase="Stabilize. Drop unmerged extras and rerun the core flow. Freeze at minute 43."
elif (( min < 52 )); then phase="FEATURE FREEZE. Independent review, verify, fix real defects only."
elif (( min < 57 )); then phase="Document. README, diagram, clean-clone check."
elif (( min < 60 )); then phase="SUBMIT NOW. No code changes."
else                      phase="TIME IS UP. Tell Ilan."
fi
message="Assignment clock: minute $min of 60. Phase: $phase"

if [[ "${1:-}" != "hook" ]]; then
  echo "$message"
  exit 0
fi

# Hook mode: always speak on a user message, otherwise only when the phase changes.
# Subagent calls are ignored so they cannot consume the main agent's reminder.
event="$2"
input=$(cat)
[[ "$input" == *'"agent_id"'* ]] && exit 0
if [[ "$event" == "PostToolUse" && "$(cat "$state/phase" 2>/dev/null)" == "$phase" ]]; then
  exit 0
fi
echo "$phase" > "$state/phase"
printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "$event" "$message"
