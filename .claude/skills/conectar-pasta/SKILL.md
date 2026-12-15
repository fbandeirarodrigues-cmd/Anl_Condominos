---
name: conectar-pasta
description: Cria em um site estático (GitHub Pages, sem servidor) o botão "📁 Conectar pasta" dos painéis de faturamento e arrecadação. Ele lê uma pasta do PC ou do OneDrive/SharePoint e as subpastas, lembra a pasta e reconecta sozinho nas próximas visitas, e grava arquivos de ajustes (JSON) dentro da pasta para quem usa a mesma pasta. Use quando pedirem para um site ou painel ler arquivos de uma pasta local, conectar pasta, lembrar a pasta, salvar alterações na pasta compartilhada, ou quando a escolha de pasta travar com OneDrive/SharePoint.
---

# Conectar pasta do PC num site estático

O site lê os arquivos direto no navegador (File System Access API), sem enviar nada para servidor. O módulo pronto está em
`pasta-conectada.js`, ao lado deste arquivo, e `exemplo.html` mostra o uso completo. Copie o módulo para o projeto (por
exemplo `assets/pasta-conectada.js`) em vez de reescrever: ele já trata os problemas que apareceram nos painéis.

## Passo a passo

1. Copie `pasta-conectada.js` para o projeto e carregue com `<script src="...">` antes do código da página.
2. Crie a instância com um `escopo` próprio do site:
   `const pasta = criaPastaConectada({ escopo: "nome_do_site", extensoes: [".csv", ".xlsx", ".xls"] });`
   O `escopo` é obrigatório quando vários sites ficam no mesmo endereço (usuario.github.io/site-a e /site-b). Eles dividem o
   armazenamento do navegador e, sem o prefixo, um site abre a pasta do outro.
3. Ligue os avisos na tela: `pasta.aoAvisar = (texto, erro) => { ... }`. Os textos já explicam o que fazer.
4. Botão: `btn.onclick = async () => { const r = await pasta.escolher(); if (r) processa(r); }`.
   `r = { pasta, gravavel, arquivos: [{ nome, arquivo, handle, tamanho, modificado }] }`. O `nome` leva o caminho da subpasta.
5. Ao abrir a página: `pasta.reconectarAoAbrir(processa, "#idDoBotao")`. Com "Permitir em todas as visitas" no aviso do
   Chrome, a pasta abre sozinha; sem isso, reconecta no primeiro clique em qualquer lugar da página.
6. Conteúdo: `await pasta.lerConteudo(item)` devolve um ArrayBuffer e tenta de novo quando o OneDrive/SharePoint ainda está
   baixando o arquivo. Não leia todos os arquivos na listagem: pasta grande trava a página.
7. Ajustes compartilhados: `await pasta.atualizarJson("ajustes_x.json", (d) => { d.chave = valor; })`. O arquivo é lido na
   hora, o `altera` muda só o que for preciso e as gravações entram em fila. Assim uma pessoa não apaga o que a outra salvou.
   Para outros arquivos (cópia do relatório, por exemplo), use `pasta.gravarArquivo(nome, conteudo)`.
8. Se o site tiver uma tela no celular, ofereça `pasta.escolherClassico()`: ele lê a pasta, mas não grava nem lembra
   (`gravavel: false`). Avise que as alterações ficam só naquele navegador.

## Regras que não podem faltar

- Só funciona em **https** ou **localhost**; em `file://` o Chrome não mostra a janela. Teste com `npx serve` ou `python -m http.server`.
- `requestPermission` e `showDirectoryPicker` precisam de um clique do usuário. Nunca chame no carregamento sem o gesto,
  porque o navegador recusa e a pasta parece "perdida".
- Peça leitura (`read`) para abrir e leitura e gravação (`readwrite`) só na hora de gravar. Pedir gravação logo na
  primeira vez assusta e faz a pessoa negar.
- Pasta renomeada ou movida no OneDrive dá `NotFoundError` ou `NotReadableError`: mostre o aviso e peça para escolher de novo.
- A janela de escolha pode não aparecer (OneDrive travado). O módulo percebe em 4 s, avisa, e a próxima tentativa abre na
  Área de Trabalho ("modo seguro"). Deixe o botão do modo alternativo visível quando houver erro.
- `navigator.storage.persist()` já é chamado em `reconectarAoAbrir`. Sem ele, o navegador pode apagar a pasta lembrada
  para liberar espaço.
- Pastas ocultas (".git", ".algo") ficam de fora, e a leitura vai até 6 níveis de subpasta (`maxNiveis`).
- Chave nova de `localStorage`/IndexedDB no site também leva o prefixo do `escopo`.

## Conferir antes de entregar

1. No Chrome, conecte uma pasta com subpastas: a lista mostra os caminhos ("Sub/arquivo.csv") e ignora as pastas ocultas.
2. Recarregue a página: com "Permitir em todas as visitas" abre sozinha; sem isso, abre no primeiro clique.
3. Grave um ajuste, abra o JSON na pasta e confira. Grave de outra aba: as duas alterações ficam no arquivo.
4. Renomeie a pasta e recarregue: aparece o aviso de pasta não encontrada, e escolher de novo funciona.
5. No Firefox ou no celular: o modo alternativo lê a pasta e o botão de salvar fica escondido.

## Neste projeto (Anl_Condominos)

- Pasta de dados: **`HOST_BASES\ANL_CONDOMINOS`**, no SharePoint "Comercial - Leste" (`General\Comercial\12 - HTML\HOST_BASES`),
  sincronizada pelo OneDrive. O navegador não aceita caminho fixo: a pessoa escolhe a pasta (HOST_BASES ou ANL_CONDOMINOS) no
  botão uma vez, e o site lembra dela. Escopo: `anl_condominos`.
- **Os dados nunca vão para o repositório**: planilhas e JSON de ajustes ficam só na pasta conectada.
  O `.gitignore` bloqueia esses arquivos.
