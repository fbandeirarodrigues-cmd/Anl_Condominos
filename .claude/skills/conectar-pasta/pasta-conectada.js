/*
 * pasta-conectada.js
 * Conecta uma pasta do PC / OneDrive / SharePoint sincronizado a um site estático (GitHub Pages),
 * usando a File System Access API. Nada é enviado para servidor: tudo é lido no navegador.
 *
 * Uso:
 *   const pasta = criaPastaConectada({ escopo: "anl_condominos", extensoes: [".csv", ".xlsx", ".xls"] });
 *   pasta.aoAvisar = (texto, erro) => { ... };
 *   botao.onclick = async () => { const r = await pasta.escolher(); if (r) processa(r); };
 *   pasta.reconectarAoAbrir(processa, "#btnPasta");
 *
 * Resultado (r): { pasta, gravavel, arquivos: [{ nome, arquivo, handle, tamanho, modificado }] }
 *   nome: caminho relativo com subpastas ("Sub/arquivo.csv")
 *   arquivo: nome do arquivo sem a subpasta
 *   handle: FileSystemFileHandle (ou File, no modo clássico)
 */
(function (global) {
  "use strict";

  const DB_NOME = "pasta-conectada";
  const DB_LOJA = "handles";
  const ESPERA_JANELA_MS = 4000;

  function abreDb() {
    return new Promise((ok, falha) => {
      const req = indexedDB.open(DB_NOME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(DB_LOJA);
      req.onsuccess = () => ok(req.result);
      req.onerror = () => falha(req.error);
    });
  }

  async function dbOp(modo, fn) {
    const db = await abreDb();
    return new Promise((ok, falha) => {
      const tx = db.transaction(DB_LOJA, modo);
      const req = fn(tx.objectStore(DB_LOJA));
      tx.oncomplete = () => { db.close(); ok(req && req.result); };
      tx.onerror = () => { db.close(); falha(tx.error); };
      tx.onabort = () => { db.close(); falha(tx.error); };
    });
  }

  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  function criaPastaConectada(opcoes) {
    const o = Object.assign({ escopo: "", extensoes: [], maxNiveis: 6 }, opcoes || {});
    if (!o.escopo) throw new Error("pasta-conectada: informe um 'escopo' único para este site.");
    const exts = o.extensoes.map((e) => e.toLowerCase());
    const chave = (k) => `${o.escopo}::${k}`;

    const api = {
      suportado: typeof global.showDirectoryPicker === "function",
      pastaAtual: null,
      aoAvisar: null,
    };

    const avisa = (texto, erro) => {
      if (typeof api.aoAvisar === "function") api.aoAvisar(texto, !!erro);
      else (erro ? console.warn : console.info)("[pasta]", texto);
    };

    const extOk = (nome) => !exts.length || exts.some((e) => nome.toLowerCase().endsWith(e));
    const oculto = (nome) => nome.startsWith(".") || nome.startsWith("~$");

    // ---------- armazenamento ----------
    const salvaHandle = (h) => dbOp("readwrite", (s) => s.put(h, chave("pasta")));
    const leHandle = () => dbOp("readonly", (s) => s.get(chave("pasta")));
    const apagaHandle = () => dbOp("readwrite", (s) => s.delete(chave("pasta")));
    const modoSeguroLigado = () => localStorage.getItem(chave("modoSeguro")) === "1";
    const ligaModoSeguro = (v) => v ? localStorage.setItem(chave("modoSeguro"), "1")
                                    : localStorage.removeItem(chave("modoSeguro"));

    // ---------- permissões ----------
    async function temPermissao(h, modo) {
      return (await h.queryPermission({ mode: modo })) === "granted";
    }
    async function pedePermissao(h, modo) {
      if (await temPermissao(h, modo)) return true;
      return (await h.requestPermission({ mode: modo })) === "granted";
    }

    // ---------- listagem ----------
    async function listar(dir) {
      const arquivos = [];
      async function percorre(d, prefixo, nivel) {
        for await (const [nome, h] of d.entries()) {
          if (oculto(nome)) continue;
          if (h.kind === "directory") {
            if (nivel < o.maxNiveis) await percorre(h, prefixo + nome + "/", nivel + 1);
          } else if (extOk(nome)) {
            let tamanho = null, modificado = null;
            try { const f = await h.getFile(); tamanho = f.size; modificado = f.lastModified; }
            catch (_) { /* arquivo só na nuvem ainda: lê depois em lerConteudo */ }
            arquivos.push({ nome: prefixo + nome, arquivo: nome, handle: h, tamanho, modificado });
          }
        }
      }
      await percorre(dir, "", 1);
      arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return arquivos;
    }

    function trataErroPasta(e) {
      if (e && (e.name === "NotFoundError" || e.name === "NotReadableError")) {
        avisa("A pasta não foi encontrada (foi renomeada, movida ou o OneDrive ainda está sincronizando). " +
              "Clique em \"Conectar pasta\" e escolha de novo.", true);
        apagaHandle().catch(() => {});
        api.pastaAtual = null;
        return null;
      }
      throw e;
    }

    async function abrir(h) {
      try {
        const arquivos = await listar(h);
        api.pastaAtual = h;
        return { pasta: h, gravavel: true, arquivos };
      } catch (e) { return trataErroPasta(e); }
    }

    // ---------- escolher (precisa de clique) ----------
    api.escolher = async function () {
      if (!api.suportado) {
        avisa("Este navegador não permite conectar pasta. Use Chrome ou Edge no computador, ou o modo alternativo.", true);
        return null;
      }
      const seguro = modoSeguroLigado();
      const op = { id: o.escopo.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32), mode: "read" };
      if (seguro) op.startIn = "desktop";

      // Detecta janela que não aparece (OneDrive travado): a página não perde o foco em 4 s.
      let abriu = false;
      const marca = () => { abriu = true; };
      global.addEventListener("blur", marca, { once: true });
      const vigia = setTimeout(() => {
        if (!abriu && document.hasFocus()) {
          ligaModoSeguro(true);
          avisa("A janela de escolha da pasta não apareceu (o OneDrive pode estar travado). " +
                "Tente de novo: a próxima janela abre na Área de Trabalho. Se não abrir, use o modo alternativo.", true);
        }
      }, ESPERA_JANELA_MS);

      let h;
      try {
        h = await global.showDirectoryPicker(op);
      } catch (e) {
        if (e && e.name === "AbortError") return null; // pessoa cancelou
        if (e && e.name === "SecurityError") {
          avisa("O navegador bloqueou a janela. Abra o site por https (ou localhost) e clique no botão de novo.", true);
          return null;
        }
        throw e;
      } finally {
        clearTimeout(vigia);
        global.removeEventListener("blur", marca);
      }
      if (seguro) ligaModoSeguro(false);
      await salvaHandle(h);
      const r = await abrir(h);
      if (r) avisa(`Pasta "${h.name}" conectada: ${r.arquivos.length} arquivo(s).`);
      return r;
    };

    // ---------- modo clássico (Firefox, celular): lê, não grava, não lembra ----------
    api.escolherClassico = function () {
      return new Promise((ok) => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.webkitdirectory = true;
        inp.multiple = true;
        inp.style.display = "none";
        inp.onchange = () => {
          const arquivos = [];
          for (const f of inp.files) {
            const partes = (f.webkitRelativePath || f.name).split("/").slice(1); // tira a pasta raiz
            if (!partes.length) partes.push(f.name);
            if (partes.some(oculto) || partes.length > o.maxNiveis || !extOk(f.name)) continue;
            arquivos.push({ nome: partes.join("/"), arquivo: f.name, handle: f, tamanho: f.size, modificado: f.lastModified });
          }
          arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          inp.remove();
          avisa("Pasta lida no modo alternativo: as alterações ficam só neste navegador.");
          ok({ pasta: null, gravavel: false, arquivos });
        };
        document.body.appendChild(inp);
        inp.click();
      });
    };

    // ---------- reconectar ao abrir a página ----------
    api.reconectarAoAbrir = async function (processa, seletorBotao) {
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_) {}
      if (!api.suportado) return;
      let h;
      try { h = await leHandle(); } catch (_) { return; }
      if (!h) return;

      if (await temPermissao(h, "read")) {
        const r = await abrir(h);
        if (r) processa(r);
        return;
      }
      // Sem "Permitir em todas as visitas": reconecta no primeiro clique em qualquer lugar.
      const btn = seletorBotao ? document.querySelector(seletorBotao) : null;
      if (btn) { btn.dataset.textoOriginal = btn.textContent; btn.textContent = `📁 Reconectar "${h.name}"`; }
      avisa(`Clique em qualquer lugar da página para reabrir a pasta "${h.name}".`);
      const aoClicar = async (ev) => {
        document.removeEventListener("pointerdown", aoClicar, true);
        // Clique no próprio botão: só reconecta, sem abrir também a janela de escolha.
        if (btn && (ev.target === btn || btn.contains(ev.target))) {
          document.addEventListener("click", (c) => { c.stopImmediatePropagation(); c.preventDefault(); },
                                    { capture: true, once: true });
        }
        try {
          if (await pedePermissao(h, "read")) {
            const r = await abrir(h);
            if (r) processa(r);
          } else {
            avisa("Permissão negada. Clique em \"Conectar pasta\" para escolher de novo.", true);
          }
        } catch (e) { trataErroPasta(e); }
        if (btn && btn.dataset.textoOriginal) btn.textContent = btn.dataset.textoOriginal;
      };
      document.addEventListener("pointerdown", aoClicar, true);
    };

    // ---------- ler conteúdo (com nova tentativa para OneDrive baixando) ----------
    api.lerConteudo = async function (item, tentativas = 4) {
      if (item.handle instanceof Blob) return item.handle.arrayBuffer();
      let ultimo;
      for (let i = 0; i < tentativas; i++) {
        try { return await (await item.handle.getFile()).arrayBuffer(); }
        catch (e) {
          ultimo = e;
          if (i === 0) avisa(`Aguardando o OneDrive baixar "${item.nome}"...`);
          await espera(1000 * (i + 1));
        }
      }
      avisa(`Não foi possível ler "${item.nome}". Abra a pasta no Explorer, clique com o botão direito ` +
            `e escolha "Sempre manter neste dispositivo".`, true);
      throw ultimo;
    };

    // ---------- gravação (pede readwrite só agora) ----------
    async function pastaGravavel() {
      const h = api.pastaAtual;
      if (!h) { avisa("Conecte a pasta antes de salvar.", true); return null; }
      if (!(await pedePermissao(h, "readwrite"))) {
        avisa("Sem permissão de gravação: as alterações não foram salvas na pasta.", true);
        return null;
      }
      return h;
    }

    // nome pode ter subpastas ("Historico/arquivo.html"): elas são criadas se não existirem.
    api.gravarArquivo = async function (nome, conteudo) {
      let h = await pastaGravavel();
      if (!h) return false;
      const partes = nome.split("/").filter(Boolean);
      const arq = partes.pop();
      for (const p of partes) h = await h.getDirectoryHandle(p, { create: true });
      const fh = await h.getFileHandle(arq, { create: true });
      const w = await fh.createWritable();
      await w.write(conteudo);
      await w.close();
      return true;
    };

    // Fila por arquivo (nesta aba) + trava entre abas (Web Locks), lendo o JSON na hora.
    const filas = {};
    api.atualizarJson = function (nome, altera) {
      const tarefa = async () => {
        const h = await pastaGravavel();
        if (!h) return null;
        const executa = async () => {
          let dados = {};
          try {
            const fh = await h.getFileHandle(nome);
            const txt = await (await fh.getFile()).text();
            if (txt.trim()) dados = JSON.parse(txt);
          } catch (e) {
            if (e.name !== "NotFoundError") {
              if (e instanceof SyntaxError) {
                avisa(`"${nome}" está com conteúdo inválido; nada foi gravado para não perder dados.`, true);
                return null;
              }
              throw e;
            }
          }
          const r = altera(dados);
          if (r !== undefined) dados = r;
          const fh = await h.getFileHandle(nome, { create: true });
          const w = await fh.createWritable();
          await w.write(JSON.stringify(dados, null, 2));
          await w.close();
          return dados;
        };
        return navigator.locks ? navigator.locks.request(chave("json:" + nome), executa) : executa();
      };
      const anterior = filas[nome] || Promise.resolve();
      const atual = anterior.catch(() => {}).then(tarefa);
      filas[nome] = atual;
      return atual;
    };

    // Lê um JSON de ajustes (ou {} se não existir).
    api.lerJson = async function (nome) {
      const h = api.pastaAtual;
      if (!h) return {};
      try { return JSON.parse((await (await (await h.getFileHandle(nome)).getFile()).text()) || "{}"); }
      catch (_) { return {}; }
    };

    api.esquecer = async function () { await apagaHandle(); api.pastaAtual = null; };

    return api;
  }

  global.criaPastaConectada = criaPastaConectada;
})(typeof window !== "undefined" ? window : globalThis);
