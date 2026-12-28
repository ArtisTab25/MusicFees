#!/usr/bin/env bash
# Pruebas de punta a punta en dos filas a la vez. Cada guion que falla se repite una vez (los equipos de GitHub a veces
# van muy lentos); si vuelve a fallar, no se publica. Al final dice todos los que fallaron, no solo el primero.
set -u
ALL=(humo nube envivo percusion ideas entrada estudio arreglar instrumentos viva visor laboratorio interfaz tocar tecnica conexiones crear grabar practicar escena sonido compartir banda pulido leer atril kits modelos gestos mano fluido manuscrito acordes ritmo propios duo respaldo ayuda)
N=${E2E_ROWS:-2}; OUT=$(mktemp -d); URL0=${1:-http://localhost:4173/}
for f in tests/e2e/*.mjs; do n=$(basename "$f" .mjs); [[ " ${ALL[*]} " == *" $n "* ]] || { echo "Falta $n en scripts/e2e.sh"; exit 1; }; done
row() { local i=$1; while [ "$i" -lt "${#ALL[@]}" ]; do local t=${ALL[$i]}; if node "tests/e2e/$t.mjs" "$URL0" > "$OUT/$t.1" 2>&1; then echo "✓ $t"; else echo "… $t falló; otra vez"; grep "✗" "$OUT/$t.1"; if node "tests/e2e/$t.mjs" "$URL0" > "$OUT/$t.2" 2>&1; then echo "✓ $t (a la segunda)"; else echo "✗ $t"; tail -40 "$OUT/$t.2"; touch "$OUT/mal.$t"; fi; fi; i=$((i + N)); done; }
for ((r = 0; r < N; r++)); do row "$r" & done; wait
if ls "$OUT"/mal.* > /dev/null 2>&1; then echo "Fallaron:"; ls "$OUT" | sed -n 's/^mal\.//p'; exit 1; fi; echo "Todo bien."
