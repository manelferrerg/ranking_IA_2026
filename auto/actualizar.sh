#!/bin/bash
# Lo ejecuta GitHub cada mañana: revisa enlaces, modelos y clasificaciones, rehace la
# página y la publica si algo ha cambiado. Con --prueba hace lo mismo sin publicar.
set -euo pipefail
cd "$(dirname "$0")/.."
node auto/revisar.mjs
node auto/montar.mjs
# La fecha del «último cambio» solo se mueve si la página es distinta de la publicada.
git diff --quiet -- index.html || node auto/montar.mjs --hoy
if [ "${1:-}" = "--prueba" ]; then
  git --no-pager diff --stat
  echo "Prueba terminada. No se publica nada."
  exit 0
fi
git add datos index.html
if git diff --cached --quiet; then echo "Sin cambios. No hace falta publicar."; exit 0; fi
git config user.name "Ranking IA (automático)"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q -m "Ranking revisado solo ($(TZ=Europe/Madrid date +%F))"
git push -q
echo "Página publicada."
