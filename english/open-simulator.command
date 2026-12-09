#!/bin/bash
# macOS: double-click in Finder to start the simulator and open the page.
# Close this Terminal window (or press Ctrl+C) to stop it.
cd "$(dirname "$0")" || exit 1
(sleep 3; open http://localhost:8765) &
python3 simulator/server.py
