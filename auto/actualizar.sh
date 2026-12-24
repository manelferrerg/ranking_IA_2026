#!/bin/bash
# Lo ejecuta GitHub cada mañana: revisa enlaces, modelos y clasificaciones, rehace la
# página y la publica si algo ha cambiado. Con --prueba hace lo mismo sin publicar.
set -euo pipefail
cd "$(dirname "$0")/.."
# Google manda cabeceras muy largas: sin ese margen, Gemini parecería no contestar.
node --max-http-header-size=65536 auto/revisar.mjs
node auto/montar.mjs
# La fecha del «último cambio» solo se mueve si la página es distinta de la publicada.
git diff --quiet -- index.html || node auto/montar.mjs --hoy
if [ "${1:-}" = "--prueba" ]; then
  echo "Prueba terminada. No se publica nada. Esto es lo que cambiaría en los datos:"
  git --no-pager diff datos
  exit 0
fi
git add datos index.html
if git diff --cached --quiet; then echo "Sin cambios. No hace falta publicar."; exit 0; fi
git config user.name "Ranking IA (automático)"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q -m "Ranking revisado solo ($(TZ=Europe/Madrid date +%F))"
git push -q
echo "Página publicada."
