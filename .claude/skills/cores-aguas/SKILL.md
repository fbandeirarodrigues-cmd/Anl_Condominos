---
name: "cores-aguas"
description: Paleta de cores oficial dos painéis e relatórios da Águas do Rio, tirada do guia institucional Aegea ("Padrão Águas do Rio", paleta institucional com Azul Mar e Turquesa Rio). Use esta skill sempre que for criar ou ajustar qualquer painel HTML, relatório, planilha Excel, apresentação PowerPoint, documento Word ou gráfico para a Águas do Rio, mesmo que o usuário não peça as cores de forma explícita. Use também quando o usuário mencionar "cores águas", "paleta Águas do Rio", "paleta Aegea", "padrão visual", "cores do painel", "cores do relatório" ou pedir que algo fique "com a cara da marca".
---

# Cores Águas (paleta institucional Aegea)

Fonte: apresentação "Padrão Águas do Rio" (slides "Paleta Institucional", "Outros grafismos" e "Ícones"). Ela substitui a
paleta antiga dos painéis (marinho `#1A2740` com laranja `#E8710A`), que **não deve mais ser usada** neste projeto.

Use as cores **exatamente** como estão aqui. Não invente tons novos; se faltar uma cor para algum uso, escolha a mais
próxima destas tabelas e diga ao usuário qual foi usada.

## Hierarquia (regra do guia)

1. **Paleta principal** (Azul Mar e Turquesa Rio, com as sombras): deve **prevalecer** no layout, principalmente em
   faixas, caixas e outros elementos de grande área.
2. **Paleta secundária**: **só em pequenos detalhes**, como ícones, elementos, números de destaque e gráficos.
3. **Paleta neutra**: complementa a principal (fundos, bordas, textos).

## Paleta principal

| Nome | HEX | RGB |
|---|---|---|
| Azul Mar | `#0027BD` | 0 39 189 |
| Azul Mar – Sombra | `#111799` | 17 23 153 |
| Turquesa Rio | `#17E3CB` | 23 227 203 |
| Turquesa Rio – Sombra | `#9DEEE7` | 157 238 231 |

## Paleta secundária (só detalhes)

| Nome | HEX |
|---|---|
| Amarelo Pequi | `#F8DC00` |
| Laranja-da-Baía | `#FE952B` |
| Vermelho Pitanga | `#FF5C60` |
| Magenta Pitaia | `#E12379` |
| Roxo Açaí | `#A11FFF` |
| Rosa Goiaba | `#FF8FE1` |
| Marrom Claro Cacau | `#AD6547` |
| Marrom Escuro Café | `#332727` |

## Paleta neutra

| Nome | HEX |
|---|---|
| Branco | `#FFFFFF` |
| Cinza 1 | `#E2E5F0` |
| Cinza 2 | `#8C91A4` |
| Cinza 3 | `#44495C` |
| Cinza 4 | `#191B23` |

## Como aplicar (painéis e relatórios)

| Uso | Cor |
|---|---|
| Cabeçalho, faixas, títulos, cabeçalho de tabela, série principal dos gráficos | Azul Mar `#0027BD` |
| Degradê do cabeçalho, texto forte, linha de total | Azul Mar – Sombra `#111799` |
| Destaques, sublinhado da aba ativa, barras de progresso, série de comparação | Turquesa Rio `#17E3CB` |
| Fundo de destaque, série clara (ex.: período anterior), hover | Turquesa Rio – Sombra `#9DEEE7` |
| Fundo da página, bordas, zebra, fundo de linha de total | Cinza 1 `#E2E5F0` (zebra: `#F4F5FA`, mistura de Cinza 1 com branco) |
| Eixos, ícones, rótulos grandes (notas pequenas: Cinza 3) | Cinza 2 `#8C91A4` |
| Texto padrão | Cinza 3 `#44495C` |
| Valores fortes | Cinza 4 `#191B23` |
| Negativo / abaixo da meta (marcador, borda, barra fina, número) | Vermelho Pitanga `#FF5C60` |
| Alerta / atenção | Laranja-da-Baía `#FE952B` |
| Positivo / acima da meta | marcador Turquesa Rio, texto Azul Mar |

Regra de significado: **Azul Mar = principal · Turquesa = destaque/positivo · Pitanga = negativo · Laranja-da-Baía = alerta.**

### Contraste (obrigatório)

- **Turquesa Rio, Turquesa Sombra, Amarelo Pequi e Rosa Goiaba não servem para texto sobre branco** (contraste baixo).
  Use-os só em preenchimentos, barras, tags e marcadores. Texto sobre eles: Azul Mar – Sombra `#111799` ou Cinza 4.
- Cinza 2 `#8C91A4` tem contraste 3,1 sobre branco: use só em eixos, grade, ícones e texto a partir de 18px (ou 14px
  negrito). Notas e rótulos pequenos vão em Cinza 3 `#44495C`.
- Sobre Azul Mar e Azul Mar – Sombra, o texto é Branco (ou Turquesa Rio para destaque).
- Número negativo em texto: Vermelho Pitanga só em tamanho grande/negrito; em texto pequeno use `#D93A3F`
  (Pitanga escurecido, contraste 4,5) e avise o usuário que é a variação de contraste.

## Grafismos do guia

- **Tags**: retângulos com cantos totalmente arredondados (pílulas), preenchidos com qualquer cor da paleta. Use para
  situação ("Acima da meta", "Abaixo", "Em análise").
- **Setas `›`** (chevrons) nas cores da paleta como marcadores de lista e navegação.
- **Linhas finas** em Azul Mar e Cinza 1 como divisórias.
- **Fundos com textura orgânica** azul e turquesa (manchas fluidas, ondas) para capa ou cabeçalho. Em HTML, aproxime com
  degradê `linear-gradient(120deg, #111799 0%, #0027BD 55%, #17E3CB 130%)` ou SVG de ondas nas mesmas cores.
- **Ícones** podem ir em qualquer cor da paleta; ícones em Azul Mar só sobre Branco, Cinza 1 ou Turquesa Sombra.

## Bloco CSS pronto (HTML)

```css
:root {
  /* principal */
  --azul-mar:#0027BD; --azul-mar-sombra:#111799; --turquesa:#17E3CB; --turquesa-sombra:#9DEEE7;
  /* secundária (só detalhes) */
  --amarelo:#F8DC00; --laranja:#FE952B; --pitanga:#FF5C60; --pitanga-texto:#D93A3F; --magenta:#E12379;
  --roxo:#A11FFF; --rosa:#FF8FE1; --cacau:#AD6547; --cafe:#332727;
  /* neutra */
  --branco:#FFFFFF; --cinza-1:#E2E5F0; --cinza-2:#8C91A4; --cinza-3:#44495C; --cinza-4:#191B23; --zebra:#F4F5FA;
  /* papéis */
  --bg:var(--cinza-1); --texto:var(--cinza-3); --forte:var(--cinza-4); --linha:var(--cinza-1);
  --positivo:var(--turquesa); --negativo:var(--pitanga); --alerta:var(--laranja);
  --graf-atual:var(--azul-mar); --graf-anterior:var(--turquesa-sombra); --graf-grade:var(--cinza-1);
}
```

Fonte: **Arial** (fonte do tema do guia), com reserva `Helvetica, sans-serif`.

## Aplicar fora do HTML

- **Excel (openpyxl):** código sem `#`. Cabeçalho de tabela fundo `0027BD`, fonte branca; sub-cabeçalho `111799`;
  linha de total `E2E5F0` em negrito; zebra `F4F5FA`; bordas `E2E5F0`; negativo fonte `D93A3F`.
- **PowerPoint:** títulos `0027BD`; faixas em Azul Mar ou Turquesa; detalhes com a paleta secundária.
- **Word:** títulos `0027BD`, subtítulos `111799`, notas `8C91A4`; tabelas como no Excel.
- **Gráficos em Python (matplotlib):** atual `#0027BD`, anterior `#9DEEE7`, destaque `#17E3CB`, negativo `#FF5C60`,
  grade `#E2E5F0`, texto `#44495C`.
