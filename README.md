# Anl_Condominos
Análise de Condomínios · Águas do Rio · Superintendência Leste.

Painel HTML estático (GitHub Pages). Os dados ficam na pasta `HOST_BASES\ANL_CONDOMINOS` (OneDrive/SharePoint) e são
lidos **no navegador** pelo botão **📁 Conectar pasta**: nenhum dado sai do computador nem entra no repositório.
Teste local: `python -m http.server` e abra no Chrome ou Edge. Versões: veja `CHANGELOG.md`.

## Painel (`index.html`)
Abas: **Radar de fuga** (7 visões, escolhidas pelos cards, numa só lista, nos 3 meses comparados (escolhidos no botão 📅), só com débito vencido), **Recuperação**
(barras "o todo" + Sankey de quem pagou em M-2 e não em M-1), **Cadastro** (a confirmar, nome de condomínio fora do critério,
titular não identificado, construtora/SPE, sem CNPJ, sem carteira, avaliados) e **Regras**. Filtros globais: probabilidade,
cidade e carteira. Clique no nome para abrir a ficha e marcar **É condomínio / Não é / Em dúvida** (gravado em
`ANL_CONDOMINOS\ajustes_condominios.json` na pasta conectada).

### Estrutura
- `assets/js/classificacao.js`: regras de identificação (ALTA/MÉDIA/BAIXA) · `motor.js`: leitura das bases e uma linha por ligação
- `assets/js/painel.js` + `assets/css/painel.css`: tela · `bases-excel.js`: leitor de .xlsx · `xlsx_mini.js`: Excel exportado
- `assets/js/pasta-conectada.js`: pasta conectada (escopo `anl_condominos`)

### Testes
```bash
node tests/validar-classificacao.js /caminho/estudo.json
```
```bash
node tests/motor-node.js /caminho/HOST_BASES 2026-12-15
```

## Skills do projeto (`.claude/skills/`)
- `cores-aguas`: paleta institucional Aegea / Águas do Rio.
- `conectar-pasta`: módulo `pasta-conectada.js` para ler e gravar na pasta conectada.
- `padrao-aegea`: padrão institucional (cores, ícones); vale sobre a `cores-aguas`.

## Ferramentas
- `tools/congelar-versao.sh <nome>`: copia `index.html` e `assets/` para `versoes/<nome>/`.
