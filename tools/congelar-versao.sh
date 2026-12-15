#!/usr/bin/env bash
# Congela a versão atual do painel em versoes/<nome>/ (fica acessível no GitHub Pages).
# Uso: tools/congelar-versao.sh v2.0-caixa
set -euo pipefail
nome="${1:?Informe o nome da versão, ex.: v2.0-caixa}"
raiz="$(cd "$(dirname "$0")/.." && pwd)"
destino="$raiz/versoes/$nome"
if [ -e "$destino" ]; then echo "Já existe: versoes/$nome" >&2; exit 1; fi
mkdir -p "$destino"
cp "$raiz/index.html" "$destino/"
cp -r "$raiz/assets" "$destino/"
printf '# %s (congelada)\n\nCópia do painel em %s, commit %s.\nNão editar: as mudanças seguem na raiz do repositório.\n' \
  "$nome" "$(date +%d/%m/%Y)" "$(git -C "$raiz" rev-parse --short HEAD)" > "$destino/LEIA-ME.md"
echo "Versão congelada em versoes/$nome"
