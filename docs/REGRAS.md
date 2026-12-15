# Regras de negócio

## Fonte da identificação
Tudo vem da **base de matrículas** `HOST_BASES\HTML_ANL_PG\BD_MATRICULAS\Base_Mat.*.xlsx` (a mais recente), lida no
navegador. Colunas usadas: NUM_LIGACAO, NOM_CLIENTE, CATEGORIA, Eco_total, VALIDA_DOC, SUPERINTENDENCIA (LESTE), além
das descritivas (SUB_CATEGORIA, UTILIZACAO, carteira, curva, CIDADE, NOM_BAIRRO, médias de faturamento e arrecadação).
O estudo "Condominios_Leste_Flags_Pagamento.xlsx" foi um esboço; serve só de gabarito para conferir as regras
(`tests/validar-classificacao.js`), não é fonte do painel.

## Critérios de classificação (`assets/js/classificacao.js`)
Filtro obrigatório: **CATEGORIA = RESIDENCIAL ou COMERCIAL e Eco_total ≥ 10**. Fora disso, a ligação pode entrar em
"Nome de condomínio fora do critério" (oportunidade cadastral) se o nome tiver termo forte ou fraco.

Nomes comparados em maiúsculas, sem acento, pontuação como espaço, termo em palavra inteira; letras soltas são juntadas
("C O H A B" = COHAB) e "C0ND" (zero) vira "COND".

| Ordem | Situação | Probabilidade |
|---|---|---|
| 1 | Titular não identificado (LOTE NAO CADASTRADO, AO CONSUMIDOR, REALIZE (O) SEU CADASTRO, NAO IDENTIFICADO, PROCURAR A AGUAS DO RIO) — verificar em campo | MÉDIA |
| 2 | Nome com termo forte, com ou sem CNPJ válido | ALTA |
| 3 | Construtora/incorporadora/SPE/engenharia — prédio novo ainda não passado ao condomínio | MÉDIA |
| 4 | CNPJ válido e nome de empresa (LTDA, S/A, hotel, escola, clínica, imobiliária, órgão público…) — conferir | MÉDIA |
| 5 | CNPJ válido sem nome de empresa (com ou sem termo fraco) | ALTA |
| 6 | Sem CNPJ válido, nome com termo fraco | MÉDIA |
| 7 | Nome de empresa sem CNPJ válido | BAIXA |
| 8 | Pessoa física ou sem indício no nome (só atende categoria e economias; pode ser vila/casa de cômodos) | BAIXA |

**Termos fortes:** CONDOMINIO e variações/erros (CONDOMNIO, CODOM…), COND, EDIFICIO/EDIF/EDF, CONJUNTO RESIDENCIAL,
PARQUE RESIDENCIAL, ASSOCIAÇÃO DE MORADORES/PROPRIETÁRIOS/CONDÔMINOS, CENTRO COMERCIAL/EMPRESARIAL/MÉDICO, SHOPPING,
BUSINESS, MALL.
**Termos fracos:** RESIDENCIAL, RESIDENCE, VILLAGE, VIVENDAS, ED, BLOCO, TORRE, CON, COHAB/CEHAB, APTO, APARTAMENTOS,
CONJUNTO/EMPREENDIMENTO HABITACIONAL.
Listas completas em `TERMOS`, no topo de `assets/js/classificacao.js`.

**Retroalimentação:** a marcação feita no painel ("É condomínio" / "Não é") vale sobre a regra.

### Conferência com o esboço (15/12/2026)
2.838 de 2.848 ligações iguais (2.407 potenciais + 441 fora do critério). As 10 diferenças seguem a regra escrita, que é
mais rigorosa que o esboço:
- 5 com CNPJ e nome de empresa (S A, SERVICES, ENSINO, TECIDOS…) passam de ALTA para MÉDIA (conferir);
- 2 "REALIZE SEU CADASTRO…" passam a titular não identificado (MÉDIA);
- "COD EDF MINI-MALHA" (EDF = edifício) e "C0NDOMINIO LAGOINHA I" passam a ter nome de condomínio;
- "S A DIST E MERCANTIL" passa a nome de empresa (BAIXA).
