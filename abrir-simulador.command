#!/bin/bash
# macOS: doble clic en Finder enciende el simulador y abre la página.
# Cierra esta ventana de Terminal (o Ctrl+C) para apagarlo.
cd "$(dirname "$0")" || exit 1
(sleep 3; open http://localhost:8765) &
python3 simulador/server.py
