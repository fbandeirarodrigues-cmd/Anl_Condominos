# Anl_Condominos: instruções do projeto

Análise de condomínios · Águas do Rio · Superintendência Leste. Painel HTML estático (GitHub Pages), lido no navegador,
no mesmo padrão do projeto DRE_ARREC.

## Versões
- `VERSAO_PAINEL` em `assets/js/painel.js` sobe a cada versão; ao mudar o que `Motor.montar` devolve, subir o "cdN" de `assinatura()` (cache do navegador).
- Ao mudar um asset, subir o `?v=` das tags em `index.html`.
- Toda versão ganha entrada no `CHANGELOG.md` (e sobe a constante de versão do painel, quando houver).
- Versões marcantes podem ser congeladas em `versoes/<nome>/` com `tools/congelar-versao.sh <nome>`.

## Dados: nunca entram no repositório
- Não commitar planilhas, CSVs, os JSON de avaliações e tratativas, HTML gerados com dados nem a pasta `Historico_painel/` (já no `.gitignore`).
- Não escrever o caminho completo do OneDrive (contém o nome de usuário); usar só `HOST_BASES\...`. Avaliações e tratativas ficam em `HOST_BASES\Registros JSON`.
- As bases são lidas só no navegador, pela pasta conectada (skill `conectar-pasta`, escopo `anl_condominos`).

## Regras de negócio
- Números negativos sempre em vermelho.
- Cores e ícones: skill `padrao-aegea` (vale sobre a `cores-aguas`); ícones em `assets/padrao-aegea/icones/`.
- Estrutura do painel: `docs/PLANO.md`. Regras de identificação de condomínio: `docs/REGRAS.md` e `assets/js/classificacao.js` (fonte: Base_Mat; o Excel do estudo é só gabarito, nunca fonte nem commit).
- Teste: `node tests/validar-classificacao.js <estudo.json fora do repo>`.
