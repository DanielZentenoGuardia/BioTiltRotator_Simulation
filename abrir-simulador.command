#!/bin/bash
# macOS: doble clic en Finder enciende el simulador y abre la página.
# Pregunta el idioma: Español (por defecto) o English.
# Cierra esta ventana de Terminal (o Ctrl+C) para apagarlo.
cd "$(dirname "$0")" || exit 1
echo "BioTilt Rotator — Simulador / Simulator"
echo "  1) Español"
echo "  2) English"
read -r -p "Elige / Choose [1]: " idioma
if [ "$idioma" = "2" ]; then
  cd english || exit 1
  SERVER=simulator/server.py
else
  SERVER=simulador/server.py
fi
(sleep 3; open http://localhost:8765) &
python3 "$SERVER"
