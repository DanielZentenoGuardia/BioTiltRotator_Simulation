#!/bin/bash
# macOS: doble clic en Finder enciende el simulador y abre la página.
# Pregunta el idioma: Español (puerto 8765, por defecto) o English (puerto 8766).
# Cierra esta ventana de Terminal (o Ctrl+C) para apagarlo.
cd "$(dirname "$0")" || exit 1
echo "BioTilt Rotator — Simulador / Simulator"
echo "  1) Español"
echo "  2) English"
read -r -p "Elige / Choose [1]: " idioma
if [ "$idioma" = "2" ]; then
  cd english || exit 1
  SERVER=simulator/server.py
  PORT=8766
else
  SERVER=simulador/server.py
  PORT=8765
fi
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "El puerto $PORT ya está en uso: el simulador ya está abierto. / Port $PORT is already in use: the simulator is already running."
  echo "Abriendo / Opening http://localhost:$PORT …"
  open "http://localhost:$PORT"
  exit 0
fi
(sleep 3; open "http://localhost:$PORT") &
python3 "$SERVER" --port "$PORT"
