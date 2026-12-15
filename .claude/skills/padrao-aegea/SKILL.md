---
name: "padrao-aegea"
description: Padrão visual institucional Aegea / Águas do Rio (arquivo "Padrão Águas do Rio.pptx"): paleta principal, secundária e neutra com hex, regras de uso, paletas de submarcas, ícones Aegea em SVG, elementos orgânicos, tags, setas e linhas. Consulte SEMPRE que for escolher uma cor, um ícone ou um grafismo em painel, Excel, PowerPoint, Word ou gráfico. Em conflito com a skill cores-aguas, este padrão institucional vale.
---

# Padrão Aegea (institucional)

Fonte: `Padrão Águas do Rio.pptx` (7 slides), enviado pelo usuário em 07/12/2026. O PPTX em si não está no repositório (público); aqui ficam a paleta, as regras e os ícones extraídos dele.

## 1. Paleta institucional

### Principal (cores de grande área: faixas, caixas, fundos, barras de destaque)
| Nome | HEX | RGB |
|---|---|---|
| Turquesa Rio | `#17E3CB` | 23, 227, 203 |
| Turquesa Rio – Sombra | `#9DEEE7` | 157, 238, 231 |
| **Azul Mar** | `#0027BD` | 0, 39, 189 |
| Azul Mar – Sombra | `#111799` | 17, 23, 153 |

Observação: no slide, o RGB do Azul Mar – Sombra aparece escrito "R17 G255 B255", que não bate com o HEX. Vale o HEX `#111799` (é a cor de preenchimento do próprio quadro).

### Secundária (só pequenos detalhes: ícones, elementos, números de destaque, gráficos)
| Nome | HEX | RGB |
|---|---|---|
| Amarelo Pequi | `#F8DC00` | 248, 220, 0 |
| Laranja-da-Baía | `#FE952B` | 254, 149, 43 |
| Vermelho Pitanga | `#FF5C60` | 255, 92, 96 |
| Magenta Pitaia | `#E12379` | 225, 35, 121 |
| Roxo Açaí | `#A11FFF` | 161, 31, 255 |
| Rosa Goiaba | `#FF8FE1` | 255, 143, 225 |
| Marrom Claro Cacau | `#AD6547` | 173, 101, 71 |
| Marrom Escuro Café | `#332727` | 51, 39, 39 |

### Neutra (complementa a principal)
| Nome | HEX |
|---|---|
| Branco | `#FFFFFF` |
| Cinza 1 | `#E2E5F0` |
| Cinza 2 | `#8C91A4` |
| Cinza 3 | `#44495C` |
| Cinza 4 | `#191B23` |

## 2. Regras de uso
- As cores **principais prevalecem** no layout, principalmente em faixas, caixas e outros elementos de grande área.
- As cores **secundárias** só em pequenos detalhes (ícones, elementos, números de destaque, gráficos). Ganham mais destaque apenas em apresentações das submarcas Aegea.
- Neutras complementam a principal (textos, linhas, fundos suaves).
- Submarcas usam sempre Turquesa Rio + Azul Mar + Branco + 1 cor própria: Instituto Aegea = Roxo Açaí; Academia Aegea = Magenta Pitaia; Respeito dá o Tom = Marrom Claro Cacau; Vem com a Gente = Amarelo Pequi. Detalhes no manual de marca da Aegea.
- Texto e títulos nos slides do padrão são em Azul Mar; fundo branco.

## 3. Ícones
- **Use apenas ícones da Aegea.** Os 10 disponíveis estão em `assets/padrao-aegea/icones/` (SVG, traço de 2,27 pt, cor original Azul Mar `#0027BD`):
  `icone-01-aperto-de-maos`, `02-coracao`, `03-tubulacao`, `04-torneira-esgoto`, `05-fluxo`, `06-mao-gota`, `07-conexao`, `08-coracao-fita`, `09-torneira`, `10-arvore`. (Os nomes descrevem o desenho; o PPT não os nomeia.)
- Podem ser usados em **qualquer cor da paleta**, independentemente da marca/submarca; cuidar só do contraste com o fundo.
- Ícone em Azul Mar vai sobre fundo **Turquesa Rio**, **Cinza 1** ou **Branco**.
- Para recolorir: trocar `rgb(0%, 15.293884%, 74.116516%)` (Azul Mar) pelo `rgb(...)` da cor desejada nos atributos `stroke` e `fill`.
- Não inventar ícones. Se faltar um, dizer ao usuário (há um banco maior "em construção" na Aegea).

## 4. Grafismos
- **Elementos orgânicos** (manchas) para destacar números e ícones: 6 formas, preenchíveis com qualquer cor da paleta (exemplo: mancha Azul Mar com número "01" em Rosa Goiaba; mancha Cinza 1 atrás de ícone Laranja).
- **Tags**: cápsulas arredondadas preenchidas com qualquer cor da paleta.
- **Setas e linhas**: setas curvas duplas e chevrons (`>`) em qualquer cor; linhas finas em Turquesa Rio, preto ou Cinza 1.
- Fundos de capa: texturas em Azul Mar / Turquesa Rio (slides 6 e 7 do PPT).

## 5. Como aplicar
- **HTML/CSS**: `--azul-mar:#0027BD; --azul-mar-sombra:#111799; --turquesa:#17E3CB; --turquesa-sombra:#9DEEE7; --cinza-1:#E2E5F0; --cinza-2:#8C91A4; --cinza-3:#44495C; --cinza-4:#191B23;` e as secundárias conforme a tabela.
- **Excel/openpyxl/xlsxwriter**: hex sem `#`; cabeçalho de tabela Azul Mar com texto branco; faixa de apoio Cinza 1.
- **Gráficos**: série principal em Azul Mar, comparativo em Turquesa Rio ou Cinza 2, alertas em Laranja-da-Baía ou Vermelho Pitanga (secundárias, só como destaque).
- Painéis anteriores usam a paleta da skill `cores-aguas` (marinho `#1A2740`). Ao mexer neles, trocar para a institucional só o que o usuário pedir.
- Já aplicado: no Sankey de recuperação, "Sem débito vencido" usa Azul Mar `#0027BD`.
