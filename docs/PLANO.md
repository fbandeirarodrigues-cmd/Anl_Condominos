# Painel de Condomínios · Leste: estrutura

Situação: v0.3.0 implementa tudo abaixo (abas Radar, Recuperação, Cadastro, Regras; retroalimentação na ficha).

Base: motor e visual do Anl_Pagantes
(radar de fuga, recuperação com Sankey, regras de pagamento do `docs/REGRAS.md` daquele projeto). Sem dados no repositório.

## Fontes (pasta conectada `HOST_BASES`, lidas no navegador)
| Base | Uso no painel |
|---|---|
| `HTML_ANL_PG\BD_MATRICULAS\Base_Mat.*.xlsx` (**fonte da identificação**) | Universo e classificação: NUM_LIGACAO, NOM_CLIENTE, CATEGORIA, SUB_CATEGORIA, UTILIZACAO, Eco_total, VALIDA_DOC, carteira, curva, CIDADE, NOM_BAIRRO, SUP, médias de faturamento/arrecadação |
| `AA.MM - Acomp. de Arrecadação.csv` (todos os meses da pasta, R1 + R4 somados; o painel compara 3 seguidos) | Pagou no mês, valor recuperado |
| `Faturamento\Fatura de ciclo MM-AAAA.csv` | Faturas vencidas em aberto, faturamento da janela |
| `SDC - Att\Saldo de contas - Vencido DD.MM.xlsx` | Débito vencido total |
| `ANL_CONDOMINOS\ajustes_condominios.json` (gravado pelo painel) | Retroalimentação: é / não é / em dúvida, nome correto, CNPJ, observação, quem e quando |

## Classificação (calculada no navegador sobre a Base_Mat; detalhe em `docs/REGRAS.md`)
O estudo em Excel foi um esboço: serve só de gabarito para os testes.
- Universo: CATEGORIA Residencial ou Comercial e Eco_total ≥ 10, Superintendência Leste.
- ALTA: nome com termo forte (CONDOMINIO, COND, EDIFICIO, CONJUNTO/PARQUE RESIDENCIAL, ASSOCIAÇÃO DE MORADORES,
  CENTRO COMERCIAL, SHOPPING…) ou CNPJ válido sem nome de empresa.
- MÉDIA: CNPJ com nome de empresa; construtora/incorporadora/SPE; termo fraco (RESIDENCIAL, ED, BLOCO, TORRE, COHAB…);
  titular não identificado (LOTE NAO CADASTRADO…).
- BAIXA: pessoa física ou empresa sem CNPJ, sem indício no nome.
- **Retroalimentação vence a regra**: ligação marcada como "É condomínio" vira CONFIRMADO; "Não é" sai do universo
  (fica numa lista de descartados, reversível).

## Abas
1. **Radar de fuga** (visual do Anl_Pagantes): visões exclusivas pelo padrão de pagamento nos 3 meses, só com débito
   vencido: 1 Parou de pagar · 2 Pulou M-1 · 3 Parou em M · 4 Pagou só M-1 · 5 Pagou os 3 meses, **mais**
   6 **Sem pagamento nos 3 meses** (no estudo é o maior grupo: 854 ligações, R$ 78,6 mi). Cards e sanfonas com
   filtro de probabilidade (ALTA/MÉDIA/BAIXA/Confirmado), cidade e carteira; Excel por visão.
2. **Recuperação**: barras "o todo" + Sankey (pagou em M-2 e não em M-1 → sem débito / recuperaram / pagaram parte /
   ainda não pagam), com quantidade, R$ e economias; popups com lista e Excel.
3. **Cadastro** (oportunidades cadastrais e fila de verificação):
   - A confirmar: MÉDIA e BAIXA, ordenadas por débito/faturamento, com botões É / Não é condomínio + observação.
   - Nome de condomínio fora do critério (Eco_total < 10, categoria INDUSTRIAL/PÚBLICA).
   - Titular não identificado e construtora/SPE (troca de titularidade).
   - CNPJ inválido em condomínio ALTA, sem carteira/curva ("-"), utilização incoerente.
4. **Regras**: critérios, termos, definições e data das bases.

## Indicadores por economia
Condomínio paga por muitas unidades: mostrar também economias e débito por economia (prioriza o maior impacto).
