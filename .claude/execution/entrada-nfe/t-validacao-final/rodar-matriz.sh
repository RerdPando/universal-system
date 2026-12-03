#!/bin/bash
# roda as celulas da matriz uma a uma (um processo pesado por vez)
export SAIDA="$1"; shift
cd "$(dirname "$0")"
for c in "$@"; do
  w="${c%x*}"; n="${c#*x}"
  node matriz.mjs "$w" "$n" > "matriz-$n-$w.out" 2>&1
  tail -3 "matriz-$n-$w.out" | cut -c1-200
done
echo FIM
