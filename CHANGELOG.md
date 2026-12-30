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

## 0.3.0 — 15/12/2026
- Primeira versão do painel (`index.html`): lê a Base_Mat, a arrecadação dos 3 últimos meses, a fatura de ciclo e o saldo de contas
  da pasta conectada (`assets/js/motor.js`), classifica os potenciais condomínios e guarda o resultado no navegador.
- Radar de fuga com 7 visões exclusivas: parou de pagar, pulou M-1, parou em M, pagou só M-1, pagou os 3 meses,
  **sem pagamento nos 3 meses** e **voltou a pagar**; cards com débito, % do débito e economias; Top 10 + "mostrar mais"; Excel por visão.
- Recuperação: barras "o todo", Sankey, cartões com popup e Excel; tooltip por cidade.
- Cadastro: a confirmar, nome de condomínio fora do critério, titular não identificado, construtora/SPE, sem CNPJ válido,
  sem carteira e avaliados; botões É / Não é / ? em cada linha.
- Ficha do condomínio com avaliação, nome correto, CNPJ e observação, gravada em `ANL_CONDOMINOS\ajustes_condominios.json`
  (histórico das últimas 10 avaliações por ligação). No modo alternativo, fica só no navegador.
- Filtros globais de probabilidade, cidade e carteira. Classificação: associação de moradores/proprietários abreviada,
  PARQUE RES e CONJ RES contam como termo forte.

## 0.4.0 — 15/12/2026
- Escolha dos 3 meses comparados: resumo na barra de filtros (📅 out → nov → dez) e, ao clicar, popup com os meses da pasta.
  Clicando no mês atual, os 2 anteriores entram sozinhos. Mostra por mês quantos condomínios pagaram, o valor, os créditos e o
  arquivo; as faturas usadas (e as que faltam), a posição e se o Saldo de contas entra.
- O motor passa a ler todos os meses de arrecadação e todas as faturas da pasta (até 13 meses) e a guardar os dados por mês:
  trocar a janela não lê a pasta de novo.
- Janela no passado: posição = último dia do mês atual, vencida = vencimento até esse dia e não paga até ele, sem Saldo de contas
  (é a foto de hoje). Aviso em laranja no resumo.
- O Cadastro não muda com a janela: usa sempre o débito de hoje.

## 0.4.1 — 15/12/2026
- Popup dos meses sem barra de rolagem: a tabela se ajusta à largura e os nomes de arquivo quebram linha.

## 0.5.0 — 16/12/2026
- Radar de fuga mais simples: uma só lista fixa, com os 10 maiores débitos e a mesma estrutura de antes (busca, cidade,
  "Mostrar mais" e Excel). Os cards das visões viram seletores: o card clicado fica destacado e troca a lista. O painel lembra
  a última visão escolhida.

## 0.5.1 — 16/12/2026
- Tabelas sem rolagem lateral: as colunas se ajustam à largura da tela e o texto quebra linha (cabeçalhos, nomes, detalhes das
  faturas). O número da ligação e os valores em R$ não se partem.

## 0.6.0 — 16/12/2026
- Nova ordem dos cards do radar: 1 Sem pagamento nos 3 meses, 2 Parou de pagar, 3 Pulou o mês do meio, 4 Parou no mês atual,
  5 Pagou só o mês do meio, 6 Voltou a pagar, 7 Pagou os 3 meses. A lista abre no card 1.
- Conferência das referências puladas pelas colunas Mês e Ano do Acomp. de Arrecadação: cada fatura mostra em que mês foi paga
  ("paga em dez" / "pagou parte em dez"), o Excel ganha a coluna "Pago em" por referência e o resumo das visões de quem voltou a
  pagar conta quem pagou referências atrasadas e quem pagou depois a fatura do mês pulado.
- Faixa de atualização das bases no padrão do DRE_ARREC: sempre abre resumida (título e bolinhas por base); o clique mostra o
  detalhe de cada base (frequência, arquivos, data de gravação, "atualizar hoje"). Arquivos do mesmo mês (R1, R4) aparecem somados.

## 0.7.0 — 16/12/2026
- Tratativas no padrão do One Page do DRE_ARREC, em todas as listas (Radar, Recuperação, Cadastro, popups e ficha): coluna
  "Tratativa" com o status Pendente, Em andamento (com o plano mais recente, ex.: "Acordo | Em andamento") ou Recuperado.
  Clicando, abre a janela para registrar (plano de ação obrigatório + texto + seu nome) e o histórico de todos os meses.
- Arquivo novo `ANL_CONDOMINOS\tratativas_condominios.json` na pasta conectada (nunca no repositório). Cada registro guarda
  data e hora, plano, texto, quem registrou e o débito vencido na hora. No modo alternativo fica só no navegador.
- Barra do radar das tratativas no Radar de fuga (cinza = pendentes no top 30 por débito, laranja = em andamento, verde =
  recuperados). Clicando, abre as listas Recuperados / Em andamento / Pendentes com Excel.
- Todos os Excel ganham as colunas Status da tratativa, Plano de ação, Data da última tratativa e o histórico completo.
- Avaliações e tratativas são gravadas sempre em `HOST_BASES\ANL_CONDOMINOS` (a subpasta é criada se não existir). Um arquivo
  antigo achado em outra subpasta é lido e levado para lá na próxima gravação.
- O topo mostra onde as avaliações e tratativas são gravadas; cada gravação confirma o caminho; aviso se a pasta conectada não
  for a HOST_BASES.

## 0.8.0 — 17/12/2026
- Tratativas compartilhadas com o One Page do DRE_ARREC: o painel passa a ler e gravar `HOST_BASES\tratativas_clientes.json`,
  no mesmo formato do One Page (ligação → nome, diretoria, histórico). O que for registrado lá aparece aqui e vice-versa.
- Gravação segura: lê o arquivo na hora de gravar (não sobrescreve o que o outro painel gravou), usa a mesma trava entre abas
  do One Page e, se o arquivo estiver com conteúdo inválido (ex.: no meio da sincronização do OneDrive), não grava nada e avisa.
  A mesma proteção vale para o arquivo de avaliações.
- O painel relê as tratativas ao abrir a janela da tratativa, ao baixar Excel e ao voltar para a aba do navegador.
- As tratativas registradas na v0.7.0 em `ANL_CONDOMINOS\tratativas_condominios.json` aparecem e são levadas para o arquivo
  compartilhado na próxima gravação (sem repetir registros).
- O topo mostra onde ficam as avaliações e as tratativas.

## 0.8.1 — 21/12/2026
- Listas da Recuperação (popup): nova coluna "Pagou" com os 3 meses da janela (verde = pagou, riscado = não pagou), como no radar.

## 0.8.2 — 21/12/2026
- Débito vencido em vermelho com ⚠ em todas as listas, popups, ficha e tratativa; totais de débito vencido dos resumos também em vermelho.
- Faturas vencidas em aberto: valor e texto "⚠ vencida · aberto" em vermelho (antes laranja).

## 0.9.0 — 21/12/2026
- Menu lateral fixo à esquerda (padrão DRE_ARREC v3.21.0, skill menu-lateral): marca "Águas do Rio · Análise de condomínios", grupos Acompanhamento (Radar de fuga, Recuperação), Cadastro e Referência (Regras), ícones próprios (radar, tendência, prédio, documento) e rodapé "Superintendência Leste".
- Menu lateral a partir de 1200 px; abaixo disso, a barra de abas no topo, agora com ícones. Não sai na impressão.
- Tabelas mais estreitas para caber com o menu: cidade quebra linha, coluna Pagou quebra em telas menores que 1400 px, espaçamento das células menor.

## 0.9.1 — 21/12/2026
- Pastas livres: as bases são achadas pelo nome do arquivo ou pelo cabeçalho em qualquer subpasta da HOST_BASES (pode organizar as pastas por tipo). Base de matrículas também é reconhecida num Excel dentro de uma pasta com "Matrículas" no nome.
- Textos de ajuda e tooltips sem os nomes de pasta antigos (HTML_ANL_PG, BD_MATRICULAS, SDC - Att).

## 0.9.2 — 21/12/2026
- Arquivos de registro na pasta "Registros JSON" da HOST_BASES: avaliações (`ajustes_condominios.json`) e tratativas (`tratativas_clientes.json`, o mesmo do One Page do DRE_ARREC).
- Os arquivos antigos (`ANL_CONDOMINOS\ajustes_condominios.json` e `tratativas_clientes.json` solto na raiz) continuam sendo lidos e são juntados, sem repetir registros, no arquivo novo na próxima gravação.

## 0.12.0 — 29/12/2026
- Tratativas: no plano "Previsão" abre o campo "Data prevista de pagamento" (obrigatório). A data é gravada no registro (`prev`, mesmo formato do One Page do DRE_ARREC) e o chip mostra "Previsão | 30/12" no lugar de "Em andamento"; histórico e Excel levam a data.

## 0.11.4 — 29/12/2026
- Identidade de cor da Superintendência Leste, igual ao DRE_ARREC v3.31: fundo azul claro (Azul Mar clareado, `#E8ECFA`) e faixa Azul Mar embaixo do cabeçalho. Impressão continua em fundo branco.

## 0.11.3 — 28/12/2026
- Barra de atualização sem o texto "Atualizar: …": ficam só as bolinhas por base e o "▾ detalhes" (o resumo vai para a dica do mouse).

## 0.11.2 — 24/12/2026
- Barra de atualização: novo item mensal "Carteira Executiva" (mesma regra do DRE_ARREC) e mesma ordem dos outros painéis (diárias primeiro, depois Base de matrículas e Carteira Executiva).

## 0.11.1 — 23/12/2026
- Faturão da Pública abreviado na linha do cliente ("Faturão 99 · Sec. Educação SG"), igual ao DRE_ARREC v3.24.1. O nome completo fica na dica, na ficha, na busca e no Excel.

## 0.11.0 — 23/12/2026
- Carteira Executiva (mesma base e regra do One Page do DRE_ARREC v3.24): arquivos "GC Privado…", "Judicial…" e "Pública…" da pasta `HOST_BASES\Carteira Executiva` (vale o mais recente de cada tipo), cruzados pela matrícula. O responsável aparece abaixo do nome do condomínio (👤) nas listas e na ficha; sem executivo ou faturão, fica em branco.
- A busca também procura pelo nome do executivo; os Excel ganham as colunas "Executivo de contas (GC Privado)", "Analista judicial" e "Faturão (Pública)".
- Meses pagos (out/nov/dez) sempre numa linha só na tabela.

## 0.10.0 — 23/12/2026
- Padrão do Guia de Marca Aegea (skill `marca-aegea`): logo Águas do Rio em vetor no topo do menu lateral e cabeçalho com a textura "Lençóis" (embutida no CSS); botões e status do cabeçalho com fundo azul translúcido para manter a leitura.

## 0.12.1 — 29/12/2026
- Faturões estaduais (Bloco 1 da Pública) com a sigla do órgão em vez do nome longo: 52 · SEEDUC UE, 57 · PMERJ, 66 · SEAP, 69 · TJRJ, 92 · CBMERJ etc. Os faturões municipais continuam como estavam.

## 0.12.2 — 30/12/2026
- Ícone da aba do navegador com o símbolo da Águas do Rio (`assets/img/favicon.svg`) no lugar do globo, igual ao DRE_ARREC 3.34.3.

## 0.13.0 — 30/12/2026
- Radar de fuga: o botão "Mostrar mais 20" do pé da lista saiu; no lugar, o botão "Ver top 50" ao lado do filtro de cidade abre um popup com os 50 maiores débitos da visão escolhida (respeita a busca e a cidade), com as mesmas colunas da lista e Excel desses 50. A lista da tela fica fixa nos 10 maiores; o "Exportar em Excel" continua trazendo a lista completa.
