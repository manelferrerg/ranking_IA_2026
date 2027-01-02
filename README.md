# Ranking IA Generativa

Página: https://manelferrerg.github.io/ranking_IA_2026/

La página se monta sola a partir de los datos. `index.html` no se edita a mano.

| Qué quieres cambiar | Dónde |
| --- | --- |
| Notas, puestos, precios y enlaces de los productos | `datos/productos.json` |
| En qué tipo y grupo sale cada producto | campos `cat` y `sub` de `datos/productos.json` |
| Nombres, orden y grupos de los tipos | `TIPOS`, al principio de `auto/montar.mjs` |
| Avisos | `datos/avisos.json` |
| Chats sin interfaz propia | `datos/chats.json` y `datos/chats-en-espera.json` |
| Novedades | `datos/novedades.json` |
| Textos de «Cómo se hizo» | `datos/como-se-hizo.json` |
| Diseño | `plantilla.html` |

Si un producto cierra, ponle `"cerrado": true` y quítale el puesto (`n`) y la nota (`score`): sale en un grupo aparte. Los demás puestos tienen que seguir sin huecos.

Después, `node auto/montar.mjs` rehace la página. Si no lo ejecutas, lo hace GitHub esa noche.

## Revisión diaria

GitHub ejecuta `auto/actualizar.sh` dos veces cada noche, a las 21:20 y a las 3:20 de Madrid (una hora más en verano). Puede empezar hasta diez horas tarde: por eso va de noche y repetida. También se puede lanzar a mano en **Actions > Revisar el ranking cada día > Run workflow**.

- Prueba todos los enlaces. Avisa de los que llevan tres días sin abrirse y de los que pasan a otra web.
- Busca modelos nuevos en HuggingChat y OpenRouter, y comprueba cuáles son gratis.
- Guarda los 10 primeros de cada clasificación de [Arena](https://arena.ai/leaderboard).

Solo publica si algo ha cambiado. Nunca toca las notas ni los puestos. Lo que va apuntando está en `datos/estado.json` y `datos/clasificaciones.json`.

Datos de Arena: [lmarena-ai/leaderboard-dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset), licencia CC BY 4.0.
