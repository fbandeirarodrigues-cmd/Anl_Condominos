# Anl_Condominos
Análise de Condomínios · Águas do Rio · Superintendência Leste.

Painel HTML estático (GitHub Pages). Os dados ficam na pasta `HOST_BASES\ANL_CONDOMINOS` (OneDrive/SharePoint) e são
lidos **no navegador** pelo botão **📁 Conectar pasta**: nenhum dado sai do computador nem entra no repositório.
Teste local: `python -m http.server` e abra no Chrome ou Edge. Versões: veja `CHANGELOG.md`.

## Skills do projeto (`.claude/skills/`)
- `cores-aguas`: paleta institucional Aegea / Águas do Rio.
- `conectar-pasta`: módulo `pasta-conectada.js` para ler e gravar na pasta conectada.

## Ferramentas
- `tools/congelar-versao.sh <nome>`: copia `index.html` e `assets/` para `versoes/<nome>/`.
