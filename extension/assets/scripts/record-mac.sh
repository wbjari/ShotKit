#!/bin/sh
# Shotkit - macOS screen recording via screencapture, stoppable via a stop file.
# Usage: record-mac.sh <output.mov> <stop-file> <done-file>
OUT="$1"
STOP="$2"
DONE="$3"
FIFO="$(mktemp -u /tmp/shotkit-rec.XXXXXX)"
mkfifo "$FIFO" || exit 1
# Open the fifo read-write ourselves so screencapture never sees EOF on stdin.
exec 3<>"$FIFO"
screencapture -v -C -k -x "$OUT" <&3 >/dev/null 2>&1 &
PID=$!

while kill -0 "$PID" 2>/dev/null && [ ! -e "$STOP" ]; do sleep 0.2; done

if kill -0 "$PID" 2>/dev/null; then
  # screencapture -v stops on any keypress on stdin; fall back to SIGINT.
  printf 'q\n' >&3
  i=0
  while kill -0 "$PID" 2>/dev/null && [ $i -lt 15 ]; do sleep 0.2; i=$((i + 1)); done
  kill -INT "$PID" 2>/dev/null
fi
wait "$PID"
CODE=$?
exec 3>&-
rm -f "$FIFO" "$STOP"
echo "$CODE" > "$DONE"
