#!/usr/bin/env bash
# Renders every video and picture file for the download page from the frames in build/frames.
# Usage: PYTHON=python BLENDER=blender bash tools/export-media.sh [state ...]
set -euo pipefail
cd "$(dirname "$0")/.."

PYTHON="${PYTHON:-python}"
BLENDER="${BLENDER:-blender}"
FRAMES="build/frames"
STATES=("$@")
[ ${#STATES[@]} -gt 0 ] || STATES=(ready in_progress overdue loan_completed)

# ratio -> frame set it is cut from, width, height
size_of() {
  case $1 in
    3x2) echo 16x9 1620 1080 ;;
    1x1) echo 1x1 1080 1080 ;;
    4x5) echo 9x16 1080 1350 ;;
    16x9) echo 16x9 1920 1080 ;;
    9x16) echo 9x16 1080 1920 ;;
  esac
}

video() { # frame set, width, height, output, [background]
  "$BLENDER" --background --factory-startup --python tools/pipeline/export_video.py -- \
    "$PWD/$FRAMES/$1" 30 90 "$2" "$3" "$PWD/$4" "${@:5}" | grep -E 'WROTE|Error'
}

for state in "${STATES[@]}"; do
  for ratio in 3x2 1x1 4x5 16x9 9x16; do
    read -r master w h <<<"$(size_of $ratio)"
    out="public/files/$state/$ratio/momo_${state}_$ratio"
    video "${state}_$master" "$w" "$h" "${out}_light.mp4" "#ffffff"
    video "${state}_$master" "$w" "$h" "${out}_dark.mp4" "#161b26"
    "$PYTHON" tools/pipeline/faststart.py "${out}_light.mp4" "${out}_dark.mp4"
    video "${state}_$master" "$w" "$h" "${out}_transparent.webm"
    "$PYTHON" tools/pipeline/export_stills.py "$FRAMES/${state}_$master" "$FRAMES/${state}_${master}_hard" "$w" "$h" "$out"
  done
done
