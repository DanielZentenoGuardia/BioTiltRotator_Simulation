#!/bin/bash
# macOS: double-click in Finder to start the simulator and open the page.
# Close this Terminal window (or press Ctrl+C) to stop it.
cd "$(dirname "$0")" || exit 1
PORT=8766
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $PORT is already in use: the simulator is already running. Opening it…"
  open "http://localhost:$PORT"
  exit 0
fi
(sleep 3; open "http://localhost:$PORT") &
python3 simulator/server.py --port "$PORT"
