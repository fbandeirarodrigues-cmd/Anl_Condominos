# Histórico de versões do painel

Versões marcantes ficam congeladas em `versoes/<nome>/`, com link próprio no GitHub Pages:
`https://fbandeirarodrigues-cmd.github.io/Anl_Condominos/versoes/<nome>/`.

Os **dados** não entram no repositório.

## 0.1.0 — 15/12/2026
- Configuração inicial do repositório importada do projeto DRE_ARREC: regras do projeto (`CLAUDE.md`), `.gitignore` de
  dados, `.nojekyll`, skills `cores-aguas` e `conectar-pasta`, e `tools/congelar-versao.sh`.

## 0.2.0 — 15/12/2026
- Classificador de potenciais condomínios (`assets/js/classificacao.js`) sobre a Base_Mat: filtro Residencial/Comercial com
  10 ou mais economias e probabilidade ALTA/MÉDIA/BAIXA com motivo. Regras em `docs/REGRAS.md`.
- Teste `tests/validar-classificacao.js` contra o esboço em Excel: 2.838 de 2.848 iguais; as 10 diferenças seguem a regra escrita.
