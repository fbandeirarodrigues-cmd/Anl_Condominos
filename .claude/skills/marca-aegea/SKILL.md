---
name: marca-aegea
description: Padroniza os painéis HTML da Águas do Rio (DRE_ARREC, Anl_Pagantes, Anl_Condominos) pelo Guia de Marca Aegea v14 (19/12/2023): logo Águas do Rio em vetor no topo do menu lateral, fundo do cabeçalho com a textura "Lençóis", paleta, tipografia, contraste do logo, ícones, texturas e grafismos. Use sempre que pedirem "padrão da marca", "guia de marca", "logo no menu", "fundo do cabeçalho com textura", "deixar igual ao painel de arrecadação" ou ao criar um painel novo. Complementa padrao-aegea (paleta e ícones) e cores-aguas; em conflito, vale o guia de marca.
---

# Marca Aegea / Águas do Rio nos painéis

Fonte: "231109_GUIA_DE_MARCA_AEGEA - Atual.pdf" (Guia de marca v14, 229 páginas). O PDF não fica no repositório (público); aqui ficam as regras e os dois arquivos de marca extraídos dele na maior resolução que o PDF tem:

| Arquivo | O que é | Origem no guia |
|---|---|---|
| `assets/logo-aguas-do-rio.svg` | Logo da concessionária "ÁGUAS DO / ae RIO" em **vetor** (nítido em qualquer tamanho). Cor = `currentColor` | p. 52 (Criação de logos · Concessionária) |
| `assets/textura-lencois.jpg` | Textura "Lençóis" azul-marinho → Azul Mar → Turquesa, 924×515 px (16 KB), a maior versão que existe no PDF | p. 85-86 (Texturas · Cores) |

## 1. Regras do guia que valem para painel

**Logo (p. 44-52)**
- Use sempre o arquivo original; não redesenhe, não distorça, não gire, não aplique sombra, gradiente ou contorno, não mude a fonte nem a posição dos elementos.
- Cor do logo conforme o fundo (p. 47):
  - Azul Mar `#0027BD` ou Azul Mar Sombra `#111799` → logo **Turquesa Rio** `#17E3CB` (versão negativa);
  - branco ou Turquesa → logo **Azul Mar**;
  - Pitaia, Açaí, Cacau, Café → logo branco.
- Área de proteção: ao redor do logo, no mínimo a altura do "a" do símbolo (p. 49, 52).
- Tamanho mínimo em tela: 35 px de altura (logotipo) e 24 px (só o símbolo "ae") (p. 50).

**Cores (p. 66-69)**
- Institucionais, predominantes: Turquesa Rio `#17E3CB`, Turquesa Rio Sombra `#9DEEE7`, Azul Mar `#0027BD`, Azul Mar Sombra `#111799`.
- Neutras, só como apoio: Branco, Cinza 1 `#E2E5F0`, Cinza 2 `#8C91A4`, Cinza 3 `#44495C`, Cinza 4 `#191B23`.
- Secundárias, só para destaque: Amarelo Pequi `#F8DC00`, Laranja-da-Baía `#FE952B`, Vermelho Pitanga `#FF5C60`, Magenta Pitaia `#E12379`, Roxo Açaí `#A11FFF`, Rosa Goiaba `#FF8FE1`, Marrom Claro Cacau `#AD6547`, Marrom Escuro Café `#332727`.
- Proporção nas peças: as institucionais dominam (ex.: 50% Azul Mar, 20% Turquesa, 10% secundária, 20% neutro).
- Regra do projeto que continua valendo: número negativo sempre em vermelho (`#D93A3F`).

**Tipografia (p. 74-79)**
- Aegea Sans (títulos) e Aegea Move (destaques) são proprietárias e não estão disponíveis na web.
- Para web e textos longos o guia manda **DM Sans** (Google Fonts). Os painéis usam Arial, a alternativa oficial do guia "quando não for possível usar as fontes institucionais" (p. 78); continue com Arial para não depender de internet nem mudar a impressão.

**Texturas (p. 85-88)**
- Podem ser fundo de peça.
- Não distorça: use `background-size: cover`, nunca esticar.
- Não aplique efeitos nem cores fora da paleta.
- Texto por cima precisa de contraste: use um véu Azul Mar Sombra translúcido do lado do texto.

**Elementos complementares (p. 63-65)**: ícones, texturas, grafismos e fotos. **No máximo 3 tipos na mesma peça**; nos painéis, o cabeçalho já usa a textura e o menu já usa os ícones, então não acrescente grafismo no cabeçalho.

## 2. Como aplicar num painel

### 2.1 Logo no topo do menu lateral (padrão da skill menu-lateral)
- Copie o conteúdo de `assets/logo-aguas-do-rio.svg` **embutido no HTML** (não use `<img src>`): assim ele vai junto no HTML independente e herda a cor pelo CSS.
- Troque o `<b>Águas do Rio</b>` do bloco `.abas-marca` por esse SVG, com `class="logo-adr"` e `role="img" aria-label="Águas do Rio"`. Mantenha o `<small>Painel Comercial</small>` embaixo.

```css
.abas-marca .logo-adr { display:block; width:150px; height:auto; color:var(--turquesa); } /* menu Azul Mar Sombra → logo Turquesa */
.abas-marca small { display:block; margin-top:10px; /* resto igual */ }
```
O menu continua Azul Mar Sombra `#111799`.

### 2.2 Fundo do cabeçalho com a textura
- Embuta a textura no CSS como `data:image/jpeg;base64,...` (≈ 22 KB), para valer no GitHub Pages e no HTML independente, que só embute CSS e JS.
- Gere a string com:
  ```bash
  base64 -w0 assets/textura-lencois.jpg
  ```

```css
.topo { color:#fff; position:relative; overflow:hidden; background-color:var(--azul-mar-sombra);
  background-image:linear-gradient(90deg, rgba(17,23,153,.78) 0%, rgba(17,23,153,.45) 40%, rgba(17,23,153,0) 70%),
    url("data:image/jpeg;base64,COLE_AQUI");
  background-size:cover, cover; background-position:center, center 64%; background-repeat:no-repeat; }
/* botões brancos translúcidos ficariam ilegíveis sobre a parte Turquesa */
.topo .btn-topo { background:rgba(17,23,153,.55); border-color:rgba(255,255,255,.55); backdrop-filter:blur(2px); }
.topo .btn-topo:hover { background:rgba(17,23,153,.8); }
```
- Remova brilhos e gradientes antigos do cabeçalho (ex.: `.topo::after` com o círculo turquesa): eles somariam um grafismo à textura.
- `center 64%` mostra a onda navy → azul → turquesa num cabeçalho baixo e largo. Se o cabeçalho for bem mais alto, teste `center 55%`.

### 2.3 O que não muda
- Impressão e PDF: as abas que escondem o cabeçalho na impressão (One Page, Fechamento) continuam iguais.
- O menu lateral não sai na impressão.

## 3. Teste antes de publicar
1. Abra o painel com dados e tire print em 1600 px, 1100 px e 390 px (celular). O texto branco do título e os botões precisam ficar legíveis do lado turquesa.
2. Gere o HTML independente e confira se logo e textura aparecem sem internet.
3. Imprima as abas One Page e Fechamento e confira se o PDF ficou igual ao anterior.
4. Mostre a prévia ao usuário; publique no `main` só depois do ok (mudança visual).

## 4. Painéis
| Painel | Repositório | Onde mexer |
|---|---|---|
| Arrecadação / DRE | `fbandeirarodrigues-cmd/DRE_ARREC` | `index.html` (`.abas-marca`), `assets/css/painel.css` (`.topo`) |
| Análise de pagantes | `fbandeirarodrigues-cmd/Anl_Pagantes` | cabeçalho e menu do `index.html` e CSS do painel |
| Condomínios | `fbandeirarodrigues-cmd/Anl_Condominos` | `index.html` e `assets/css` do painel |
