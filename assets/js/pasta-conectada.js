/* pasta-conectada.js — botão "📁 Conectar pasta" para sites estáticos (GitHub Pages).
   Lê uma pasta do PC ou do OneDrive/SharePoint direto no navegador (File System Access API),
   lembra a pasta (IndexedDB) e grava ajustes em JSON dentro dela. Nada é enviado a servidor.

   Uso:
     const pasta = criaPastaConectada({ escopo: "meu_site", extensoes: [".json"] });
     pasta.aoAvisar = (texto, erro) => { ... };
     botao.onclick = async () => { const r = await pasta.escolher(); if (r) processa(r); };
     pasta.reconectarAoAbrir(processa, "#botao");
   r = { pasta, gravavel, arquivos: [{ nome, arquivo, handle, tamanho, modificado }] }
*/
(function (global) {
  "use strict";

  function criaPastaConectada(opcoes) {
    const o = Object.assign({ escopo: "", extensoes: [], maxNiveis: 6, tempoJanela: 4000 }, opcoes || {});
    if (!o.escopo) throw new Error("criaPastaConectada: informe o 'escopo' do site.");
    const ext = o.extensoes.map((e) => e.toLowerCase());
    const chave = (k) => o.escopo + ":" + k;
    const suportado = typeof global.showDirectoryPicker === "function";

    let dirAtual = null;          // FileSystemDirectoryHandle em uso
    let fila = Promise.resolve(); // gravações em sequência
    let pendente = null;          // pasta lembrada aguardando o clique para pedir permissão

    const api = {
      suportado,
      aoAvisar: null,
      get nome() { return dirAtual ? dirAtual.name : null; },
      escolher, escolherClassico, reconectarAoAbrir, lerConteudo, atualizarJson, lerJson, gravarArquivo, esquecer, relistar,
    };
    const avisar = (t, erro) => { try { api.aoAvisar && api.aoAvisar(t, !!erro); } catch (e) { /* aviso nunca derruba a página */ } };

    /* ---------- IndexedDB (guarda o handle da pasta) ---------- */
    function db() {
      return new Promise((ok, falha) => {
        const r = indexedDB.open(chave("pasta"), 1);
        r.onupgradeneeded = () => r.result.createObjectStore("h");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => falha(r.error);
      });
    }
    async function idb(modo, fn) {
      const d = await db();
      return new Promise((ok, falha) => {
        const tx = d.transaction("h", modo), req = fn(tx.objectStore("h"));
        tx.oncomplete = () => { d.close(); ok(req && req.result); };
        tx.onerror = () => { d.close(); falha(tx.error); };
      });
    }
    const guardar = (h) => idb("readwrite", (s) => s.put(h, "pasta")).catch(() => {});
    const lembrada = () => idb("readonly", (s) => s.get("pasta")).catch(() => null);
    async function esquecer() { dirAtual = null; pendente = null; await idb("readwrite", (s) => s.delete("pasta")).catch(() => {}); }

    /* ---------- listagem ---------- */
    const aceita = (nome) => !ext.length || ext.some((e) => nome.toLowerCase().endsWith(e));
    async function listar(dir, prefixo, nivel, saida) {
      for await (const h of dir.values()) {
        if (h.name.startsWith(".")) continue; // .git, .algo
        const nome = prefixo + h.name;
        if (h.kind === "directory") {
          if (nivel < o.maxNiveis) await listar(h, nome + "/", nivel + 1, saida);
        } else if (aceita(h.name)) {
          let arquivo = null;
          try { arquivo = await h.getFile(); } catch (e) { /* OneDrive ainda baixando: lido depois em lerConteudo */ }
          saida.push({ nome, arquivo, handle: h, tamanho: arquivo ? arquivo.size : null, modificado: arquivo ? new Date(arquivo.lastModified) : null });
        }
      }
      return saida;
    }
    async function abrir(dir) {
      const arquivos = await listar(dir, "", 1, []);
      arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      let gravavel = false;
      try { gravavel = (await dir.queryPermission({ mode: "readwrite" })) === "granted"; } catch (e) { /* */ }
      dirAtual = dir;
      return { pasta: dir.name, gravavel, arquivos };
    }
    function erroPasta(e, nome) {
      if (e && (e.name === "NotFoundError" || e.name === "NotReadableError")) {
        avisar("A pasta \"" + nome + "\" não foi encontrada. Ela pode ter sido renomeada ou movida no OneDrive. Clique em \"Conectar pasta\" e escolha de novo.", true);
        esquecer();
      } else {
        avisar("Não foi possível ler a pasta \"" + nome + "\" (" + (e && e.message || e) + ").", true);
      }
      return null;
    }

    /* ---------- escolher pasta ---------- */
    async function escolher() {
      if (pendente) return reconectar(pendente);
      if (!suportado) {
        avisar("Este navegador não conecta pastas. Use o Chrome ou o Edge no computador, ou o modo alternativo (lê a pasta, mas não grava nem lembra).", true);
        return null;
      }
      const seguro = localStorage.getItem(chave("modoSeguro")) === "1";
      const opc = { id: o.escopo.replace(/[^\w-]/g, "_").slice(0, 32), mode: "read" };
      if (seguro) opc.startIn = "desktop";
      let travou = false;
      const vigia = setTimeout(() => {
        // a janela de escolha tira o foco da página; foco ainda aqui = a janela não abriu
        if (document.hasFocus()) {
          travou = true;
          try { localStorage.setItem(chave("modoSeguro"), "1"); } catch (e) { /* */ }
          avisar("A janela de escolha não abriu (o OneDrive pode estar travado). Clique de novo em \"Conectar pasta\": a janela vai abrir na Área de Trabalho. Se não abrir, use o modo alternativo.", true);
        }
      }, o.tempoJanela);
      let dir;
      try {
        dir = await global.showDirectoryPicker(opc);
      } catch (e) {
        clearTimeout(vigia);
        if (e && e.name === "AbortError") return null; // cancelou
        if (e && e.name === "SecurityError") { avisar("O navegador só abre pastas a partir de um clique, em https ou localhost.", true); return null; }
        return erroPasta(e, "escolhida");
      }
      clearTimeout(vigia);
      if (!travou && seguro) try { localStorage.removeItem(chave("modoSeguro")); } catch (e) { /* */ }
      await guardar(dir);
      pendente = null;
      try { return await abrir(dir); } catch (e) { return erroPasta(e, dir.name); }
    }

    /* ---------- ler de novo a pasta já conectada (arquivos novos ou alterados) ---------- */
    async function relistar() {
      if (!dirAtual) { avisar("Nenhuma pasta conectada. Clique em \"Conectar pasta\".", true); return null; }
      try { return await abrir(dirAtual); } catch (e) { return erroPasta(e, dirAtual.name); }
    }

    /* ---------- modo alternativo (Firefox, celular): lê, não grava nem lembra ---------- */
    function escolherClassico() {
      return new Promise((ok) => {
        const inp = document.createElement("input");
        inp.type = "file"; inp.multiple = true; inp.webkitdirectory = true; inp.style.display = "none";
        let feito = false;
        const fim = (v) => { if (feito) return; feito = true; inp.remove(); ok(v); };
        inp.addEventListener("cancel", () => fim(null));
        inp.addEventListener("change", () => {
          const fs = [...(inp.files || [])];
          if (!fs.length) return fim(null);
          const raiz = (fs[0].webkitRelativePath || "").split("/")[0] || "pasta";
          const arquivos = [];
          fs.forEach((f) => {
            const partes = (f.webkitRelativePath || f.name).split("/").slice(1);
            if (!partes.length) partes.push(f.name);
            if (partes.some((p) => p.startsWith("."))) return;
            if (partes.length > o.maxNiveis) return;
            if (!aceita(f.name)) return;
            arquivos.push({ nome: partes.join("/"), arquivo: f, handle: null, tamanho: f.size, modificado: new Date(f.lastModified) });
          });
          arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          avisar("Modo alternativo: a pasta foi lida, mas não fica lembrada e as alterações ficam só neste navegador.");
          fim({ pasta: raiz, gravavel: false, arquivos });
        });
        document.body.appendChild(inp);
        inp.click();
      });
    }

    /* ---------- reconectar nas próximas visitas ---------- */
    async function reconectar(h) {
      try {
        const p = await h.requestPermission({ mode: "read" });
        if (p !== "granted") { avisar("Permissão negada para a pasta \"" + h.name + "\". Clique em \"Conectar pasta\" para tentar de novo.", true); return null; }
        pendente = null;
        return await abrir(h);
      } catch (e) { pendente = null; return erroPasta(e, h.name); }
    }
    async function reconectarAoAbrir(processa, seletorBotao) {
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* */ }
      if (!suportado) return;
      const h = await lembrada();
      if (!h) return;
      let estado = "prompt";
      try { estado = await h.queryPermission({ mode: "read" }); } catch (e) { /* */ }
      if (estado === "granted") {
        try { const r = await abrir(h); processa(r); } catch (e) { erroPasta(e, h.name); }
        return;
      }
      // sem "Permitir em todas as visitas": precisa de um clique do usuário
      pendente = h;
      // seletorBotao pode indicar mais de um botão ("#a, #b"): todos mostram "Reconectar"
      const btns = seletorBotao ? [...document.querySelectorAll(seletorBotao)] : [];
      const textos = btns.map((b) => b.textContent);
      btns.forEach((b) => { b.textContent = "📁 Reconectar \"" + h.name + "\""; });
      avisar("Clique em qualquer lugar da página para reconectar a pasta \"" + h.name + "\".");
      const aoClicar = async (ev) => {
        document.removeEventListener("click", aoClicar, true);
        if (!pendente) return;
        // clique no próprio botão: reconecta aqui e não deixa o botão abrir a janela de escolha
        if (seletorBotao && ev.target.closest && ev.target.closest(seletorBotao)) { ev.stopPropagation(); ev.preventDefault(); }
        const r = await reconectar(h);
        btns.forEach((b, i) => { b.textContent = textos[i]; });
        if (r) processa(r);
      };
      document.addEventListener("click", aoClicar, true);
    }

    /* ---------- leitura (com nova tentativa para OneDrive/SharePoint) ---------- */
    async function lerConteudo(item, tentativas) {
      const max = tentativas || 4;
      for (let i = 1; ; i++) {
        try {
          const f = item.handle ? await item.handle.getFile() : item.arquivo;
          return await f.arrayBuffer();
        } catch (e) {
          if (i >= max) throw e;
          avisar("Aguardando o OneDrive baixar \"" + item.nome + "\" (tentativa " + (i + 1) + " de " + max + ")...");
          await new Promise((r) => setTimeout(r, 1500 * i));
        }
      }
    }

    /* ---------- gravação ---------- */
    async function permissaoGravar() {
      if (!dirAtual) throw new Error("Nenhuma pasta conectada para gravar.");
      if ((await dirAtual.queryPermission({ mode: "readwrite" })) === "granted") return;
      if ((await dirAtual.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("Permissão de gravação negada.");
    }
    async function arquivoNaPasta(nome) {
      const partes = nome.split("/").filter(Boolean);
      let d = dirAtual;
      for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
      return d.getFileHandle(partes[partes.length - 1], { create: true });
    }
    function emFila(tarefa) {
      const p = fila.then(tarefa);
      fila = p.catch(() => {});
      return p;
    }
    function gravarArquivo(nome, conteudo) {
      return emFila(async () => {
        await permissaoGravar();
        const fh = await arquivoNaPasta(nome);
        const w = await fh.createWritable();
        await w.write(conteudo);
        await w.close();
      });
    }
    // Lê o JSON na hora da gravação (nunca grava por cima com dados velhos da memória). Se o arquivo existir com conteúdo
    // inválido (ex.: no meio de uma sincronização do OneDrive), não grava nada, para não perder dados.
    // opc.trava: nome da trava entre abas (Web Locks); arquivos compartilhados com outro painel usam a mesma trava dele.
    function atualizarJson(nome, altera, opc) {
      return emFila(async () => {
        await permissaoGravar();
        const executa = async () => {
          const fh = await arquivoNaPasta(nome);
          let d = {};
          const t = await (await fh.getFile()).text();
          if (t.trim()) { try { d = JSON.parse(t); } catch (e) { throw new Error('"' + nome + '" está com conteúdo inválido; nada foi gravado para não perder dados. Espere o OneDrive terminar de sincronizar e tente de novo.'); } }
          const r = altera(d);
          if (r !== undefined) d = r;
          const w = await fh.createWritable();
          await w.write(JSON.stringify(d, null, 2));
          await w.close();
          return d;
        };
        const trava = (opc && opc.trava) || "pasta::json:" + nome;
        return global.navigator && navigator.locks ? navigator.locks.request(trava, executa) : executa();
      });
    }
    // Lê um JSON da pasta conectada na hora (caminho com subpastas). Devolve null se não existir; erro se for inválido.
    async function lerJson(nome) {
      if (!dirAtual) return null;
      const partes = nome.split("/").filter(Boolean);
      let d = dirAtual, fh;
      try { for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p); fh = await d.getFileHandle(partes[partes.length - 1]); }
      catch (e) { if (e && e.name === "NotFoundError") return null; throw e; }
      const t = await (await fh.getFile()).text();
      return t.trim() ? JSON.parse(t) : {};
    }

    return api;
  }

  global.criaPastaConectada = criaPastaConectada;
})(window);
