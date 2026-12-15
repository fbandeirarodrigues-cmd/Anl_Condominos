/* bases-excel.js — monta os dados do painel direto do Excel
   "Acompanhamento_Cobranca_Out_x_Nov_2026_com_SDC.xlsx" (gerado por src/excel/build_excel.py).

   Lê o .xlsx no navegador, em partes (stream), sem carregar o arquivo inteiro na memória:
   - aba "Acompanhamento"      → todos os clientes da base (indicadores, SDC, listas);
   - aba "Lista de Cobrança"   → bairro, endereço e situação da entrega das vencidas;
   - aba "Base Out (Fechado)"  → classificação (USUARIO, GC - B...) por ligação;
   - aba "Dashboard"           → data de referência (p_Hoje, célula C98).
   Usa os valores calculados que o Excel guarda junto das fórmulas. Nada sai do computador.

   Uso: const r = await BasesExcel.montar(arquivoXlsx, (texto, fracao) => {...});
        r = { D, SD, DATA, DATA2 }  (mesmo formato de resumo.json, data.json e sdc.json)
   Funciona no navegador e no Node 22 (Blob + DecompressionStream). */
(function (global) {
  "use strict";

  /* ---------------- ZIP ---------------- */
  async function bytes(blob, ini, fim) { return new Uint8Array(await blob.slice(ini, fim).arrayBuffer()); }
  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

  async function zipEntradas(blob) {
    const tam = blob.size, ini = Math.max(0, tam - 66000), fim = await bytes(blob, ini, tam);
    let p = -1;
    for (let i = fim.length - 22; i >= 0; i--) if (u32(fim, i) === 0x06054b50) { p = i; break; }
    if (p < 0) throw new Error("o arquivo não é um .xlsx válido (ZIP sem diretório central)");
    const n = u16(fim, p + 10), cdTam = u32(fim, p + 12), cdOff = u32(fim, p + 16);
    if (cdOff === 0xffffffff) throw new Error("arquivo .xlsx grande demais (ZIP64 não suportado)");
    const cd = await bytes(blob, cdOff, cdOff + cdTam), dec = new TextDecoder("utf-8"), out = {};
    for (let i = 0, k = 0; k < n; k++) {
      if (u32(cd, i) !== 0x02014b50) throw new Error("diretório do .xlsx corrompido");
      const metodo = u16(cd, i + 10), csz = u32(cd, i + 20), usz = u32(cd, i + 24);
      const ln = u16(cd, i + 28), le = u16(cd, i + 30), lc = u16(cd, i + 32), loc = u32(cd, i + 42);
      out[dec.decode(cd.subarray(i + 46, i + 46 + ln))] = { metodo, csz, usz, loc };
      i += 46 + ln + le + lc;
    }
    return out;
  }
  async function streamTexto(blob, e) {
    const h = await bytes(blob, e.loc, e.loc + 30);
    const ini = e.loc + 30 + u16(h, 26) + u16(h, 28);
    let s = blob.slice(ini, ini + e.csz).stream();
    if (e.metodo === 8) s = s.pipeThrough(new DecompressionStream("deflate-raw"));
    else if (e.metodo !== 0) throw new Error("compressão do .xlsx não suportada (" + e.metodo + ")");
    return s.pipeThrough(new TextDecoderStream("utf-8"));
  }
  async function textoInteiro(blob, e) {
    const r = (await streamTexto(blob, e)).getReader(); let t = "";
    for (;;) { const { done, value } = await r.read(); if (done) return t; t += value; }
  }

  /* ---------------- XML da planilha ---------------- */
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  const desc = (s) => s.indexOf("&") < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, c) =>
    c[0] === "#" ? String.fromCodePoint(c[1] === "x" || c[1] === "X" ? parseInt(c.slice(2), 16) : +c.slice(1)) : (ENT[c] ?? m));
  const textosT = (x) => { let t = "", re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, m; while ((m = re.exec(x))) t += m[1]; return desc(t); };

  async function lerShared(blob, ent) {
    const e = ent["xl/sharedStrings.xml"]; if (!e) return [];
    const x = await textoInteiro(blob, e), out = [], re = /<si>([\s\S]*?)<\/si>/g; let m;
    while ((m = re.exec(x))) out.push(textosT(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
    return out;
  }
  async function caminhosAbas(blob, ent) {
    const wb = await textoInteiro(blob, ent["xl/workbook.xml"]), rel = await textoInteiro(blob, ent["xl/_rels/workbook.xml.rels"]);
    const alvo = {}; rel.replace(/<Relationship\b[^>]*>/g, (t) => {
      const id = /Id="([^"]+)"/.exec(t), tg = /Target="([^"]+)"/.exec(t); if (id && tg) alvo[id[1]] = tg[1]; return t; });
    const abas = {}; wb.replace(/<sheet\b[^>]*>/g, (t) => {
      const nm = /name="([^"]+)"/.exec(t), id = /r:id="([^"]+)"/.exec(t);
      if (nm && id && alvo[id[1]]) { const a = alvo[id[1]].replace(/^\//, ""); abas[desc(nm[1])] = a.startsWith("xl/") ? a : "xl/" + a; }
      return t; });
    return abas;
  }
  /* Percorre as linhas de uma aba. cols: letras de coluna desejadas (outras são ignoradas, mais rápido).
     aoLinha(obj, numeroDaLinha) recebe {A: valor, B: valor, ...}. */
  async function lerAba(blob, ent, sst, caminho, cols, aoLinha, aoBytes) {
    const e = ent[caminho]; if (!e) throw new Error("aba não encontrada no .xlsx: " + caminho);
    const quero = cols ? new Set(cols) : null, r = (await streamTexto(blob, e)).getReader();
    let buf = "", lidos = 0;
    const linha = (x) => {
      const mr = /^<row\b[^>]*?\br="(\d+)"/.exec(x), n = mr ? +mr[1] : 0, o = {};
      let p = 0;
      for (;;) {
        const c = x.indexOf("<c ", p); if (c < 0) break;
        const fimTag = x.indexOf(">", c), tag = x.slice(c, fimTag + 1);
        const ref = /\br="([A-Z]+)/.exec(tag), col = ref ? ref[1] : "";
        let fimC;
        if (tag.endsWith("/>")) { p = fimTag + 1; continue; }
        fimC = x.indexOf("</c>", fimTag); p = fimC + 4;
        if (quero && !quero.has(col)) continue;
        const corpo = x.slice(fimTag + 1, fimC), t = /\bt="(\w+)"/.exec(tag), tipo = t ? t[1] : "n";
        let v = null;
        if (tipo === "inlineStr") v = textosT(corpo);
        else {
          const mv = /<v>([\s\S]*?)<\/v>/.exec(corpo);
          if (mv) v = tipo === "s" ? sst[+mv[1]] : tipo === "str" || tipo === "e" ? desc(mv[1]) : tipo === "b" ? mv[1] === "1" : +mv[1];
        }
        if (v !== null && v !== "") o[col] = v;
      }
      aoLinha(o, n);
    };
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      buf += value; lidos += value.length;
      let i = 0;
      for (;;) {
        // sem "<row" no resto: guarda os últimos caracteres (o pedaço pode ter parado no meio de "<row")
        const a = buf.indexOf("<row", i); if (a < 0) { i = Math.max(i, buf.length - 4); break; }
        const b = buf.indexOf("</row>", a); if (b < 0) { i = a; break; }
        linha(buf.slice(a, b)); i = b + 6;
      }
      buf = buf.slice(i);
      if (aoBytes) aoBytes(lidos, e.usz);
    }
  }

  /* ---------------- montagem dos dados do painel ---------------- */
  const ZONAS = [["SAO GONCALO", "São Gonçalo"], ["MARICA", "Maricá"], ["ITABORAI", "Itaboraí"], ["TANGUA", "Tanguá"], ["SAQUAREMA", "Saquarema"]];
  const zonaNome = (z) => { const s = String(z || "").replace(/^\d+\s*-\s*/, "").trim().toUpperCase(); const k = ZONAS.find((x) => x[0] === s); return k ? k[1] : s; };
  const STATUS = ["VENCIDA", "VENCE HOJE", "A VENCER", "QUITADA", "FATURA ZERADA", "SEM FATURA 11/26"];
  const FAIXAS = ["1 a 7 dias", "8 a 15 dias", "16 a 30 dias", "Acima de 30 dias"];
  const PERFIL = ["Pagou em out e não pagou em nov", "Pagou em out e nov", "Adiantou referência (em dia)"];
  const FX = ["0. Sem saldo vencido", "1. Até R$ 100", "2. De R$ 100 a R$ 500", "3. De R$ 500 a R$ 1.000", "4. De R$ 1.000 a R$ 5.000", "5. De R$ 5.000 a R$ 20.000", "6. Acima de R$ 20.000"];
  const CK = ["Compatível", "SDC menor que o saldo 11/26 (conferir)", "Sem saldo no SDC (conferir pagamento em 01/12)"];
  const num = (v) => typeof v === "number" ? v : v == null || v === "" || v === "-" ? 0 : (+String(v).replace(/\./g, "").replace(",", ".") || 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  const lig = (v) => typeof v === "number" ? String(Math.round(v)) : String(v || "").trim();
  const iso = (s) => { if (typeof s !== "number" || !s) return ""; const d = new Date(Math.round((s - 25569) * 86400000)); return d.toISOString().slice(0, 10); };
  const br = (s) => { const i = iso(s); return i ? i.slice(8, 10) + "/" + i.slice(5, 7) + "/" + i.slice(0, 4) : ""; };
  const perfilIdx = (u) => { const s = String(u || "").toLowerCase(); return s.includes("não pagou") || s.includes("nao pagou") ? 0 : s.includes("out e nov") ? 1 : 2; };
  const faixaAtraso = (d) => d <= 7 ? 0 : d <= 15 ? 1 : d <= 30 ? 2 : 3;
  const fxIdx = (sd) => sd <= 0 ? 0 : sd <= 100 ? 1 : sd <= 500 ? 2 : sd <= 1000 ? 3 : sd <= 5000 ? 4 : sd <= 20000 ? 5 : 6;
  const TOL = 0.5;

  async function montar(arquivo, aoProgresso) {
    const prog = aoProgresso || (() => {});
    prog("Abrindo o Excel...", 0);
    const ent = await zipEntradas(arquivo), abas = await caminhosAbas(arquivo, ent), sst = await lerShared(arquivo, ent);
    const precisa = (n) => { if (!abas[n]) throw new Error("o Excel não tem a aba \"" + n + "\""); return abas[n]; };
    const pAc = precisa("Acompanhamento"), pLi = abas["Lista de Cobrança"], pOut = abas["Base Out (Fechado)"], pDa = abas["Dashboard"];
    const peso = { ac: ent[pAc].usz, li: pLi ? ent[pLi].usz : 0, out: pOut ? ent[pOut].usz : 0 }, total = peso.ac + peso.li + peso.out || 1;
    let feito = 0; const avanca = (txt) => (l) => prog(txt, Math.min(0.99, (feito + l) / total));

    // data de referência
    let hoje = "";
    if (pDa) await lerAba(arquivo, ent, sst, pDa, ["C"], (o, n) => { if (n === 98 && typeof o.C === "number") hoje = br(o.C); });

    // Acompanhamento: colunas pela posição gravada por build_excel.py
    // B lig · C cliente · D zona · S VL_FAT · T venc · U conclusão · W situação · X pago ref · Y saldo · Z dias
    // AC sit. ligação · AD categoria · AE saldo SDC · AF contas · AG multa · AH juros · AI cluster · AJ conferência
    const base = [];
    await lerAba(arquivo, ent, sst, pAc, ["B", "C", "D", "S", "T", "U", "W", "X", "Y", "Z", "AC", "AD", "AE", "AF", "AG", "AH", "AI", "AJ"], (o, n) => {
      if (n === 1 || o.B == null) return;
      const w = String(o.W || "").trim().toUpperCase(), st = w.startsWith("SEM FATURA") ? 5 : STATUS.indexOf(w), sd = r2(num(o.AE));
      const x = typeof o.AI === "string" && /^\d\./.test(o.AI) ? +o.AI[0] : fxIdx(sd);
      const ckt = String(o.AJ || "").trim(), ck = ckt ? CK.findIndex((c) => c.toLowerCase() === ckt.toLowerCase()) : -1;
      base.push({
        l: lig(o.B), c: String(o.C || "").trim(), z: zonaNome(o.D), k: String(o.AD || "").trim() || "SEM CATEGORIA",
        s: String(o.AC || "").trim().charAt(0), f: o.S == null || o.S === "" ? null : r2(num(o.S)), v: iso(o.T),
        u: perfilIdx(o.U), t: st < 0 ? 5 : st, p: r2(num(o.X)), y: r2(num(o.Y)), d: Math.round(num(o.Z)),
        sd, nc: Math.round(num(o.AF)), mu: r2(num(o.AG)), ju: r2(num(o.AH)), x, ck,
      });
    }, avanca("Lendo a aba Acompanhamento..."));
    feito += peso.ac;
    if (!base.length) throw new Error("a aba Acompanhamento está vazia");

    const ligVenc = new Set(base.filter((r) => r.t === 0).map((r) => r.l));

    // Lista de Cobrança: bairro, endereço, situação da entrega (cabeçalho na linha 4)
    const extra = new Map();
    if (pLi) await lerAba(arquivo, ent, sst, pLi, ["B", "F", "G", "I"], (o, n) => {
      if (n <= 4 || o.B == null) return;
      extra.set(lig(o.B), { b: String(o.F || "").trim(), a: String(o.G || "").trim(), e: String(o.I || "").trim() });
    }, avanca("Lendo a aba Lista de Cobrança..."));
    feito += peso.li;

    // Base Out: classificação por ligação (A = Nº Ligação, M = Classificação)
    const clas = new Map();
    if (pOut) await lerAba(arquivo, ent, sst, pOut, ["A", "M"], (o, n) => {
      if (n === 1 || o.A == null) return;
      const l = lig(o.A); if (!ligVenc.has(l) || clas.has(l)) return;
      const m = String(o.M || "").trim(); if (m) clas.set(l, m);
    }, avanca("Lendo a aba Base Out (classificação)..."));
    feito += peso.out;
    prog("Calculando indicadores...", 0.995);
    const r = agregar(base, { extra, clas, hoje: hoje || "01/12/2026", per: PER_PADRAO, temSdc: true });
    prog("Pronto.", 1);
    return r;
  }

  /* Período padrão (material de Out × Nov 2026), usado pelo Excel pronto e pelos JSON antigos. */
  const PER_PADRAO = { ciclo: "11/26", cicloArq: "11-26", mesBase: "outubro", mesAtual: "novembro", abBase: "out", abAtual: "nov",
    baseIni: "01/10", baseFim: "31/10/2026", adiant: "01/11/2026", corte: "30/11", corteAno: "30/11/2026", diaPos: "01/12",
    sdcData: "01/12/2026", sdcDia: "01/12" };

  /* Monta D, SD, DATA e DATA2 a partir das linhas da base (um objeto por cliente).
     r = { l, c, z, k, s, f (null = sem fatura), v (AAAA-MM-DD), u (perfil 0/1/2), t (situação 0..5), p, y, d, sd, nc, mu, ju, x, ck,
           tt (true = nome diferente no mês atual ou na fatura: possível troca de titular) } */
  function agregar(base, o) {
    const per = o.per || PER_PADRAO, extra = o.extra || new Map(), clas = o.clas || new Map();
    const STN = STATUS.slice(0, 5).concat(["SEM FATURA " + per.ciclo]);
    const venc = base.filter((r) => r.t === 0);
    const soma = (L, f) => r2(L.reduce((a, r) => a + f(r), 0)), sy = (L) => soma(L, (r) => r.y);
    const alta = venc.filter((r) => r.u === 0), hojeL = base.filter((r) => r.t === 1);
    const fxAtraso = FAIXAS.map((n, i) => { const L = venc.filter((r) => faixaAtraso(r.d) === i); return { n, c: L.length, v: sy(L) }; }).filter((f, i) => i < 3 || f.c);
    const perfis = ["Pagou em " + per.abBase + " e não pagou em " + per.abAtual, "Pagou em " + per.abBase + " e " + per.abAtual, PERFIL[2]];
    const D = {
      hoje: o.hoje, per, n: base.length, fat: soma(base, (r) => r.f || 0),
      nV: venc.length, sV: sy(venc), nA: alta.length, sA: sy(alta), nH: hojeL.length, sH: sy(hojeL),
      nQ: base.filter((r) => r.t === 3).length, grande: venc.filter((r) => r.y >= 5000).length,
      status: STN.map((n, i) => { const L = base.filter((r) => r.t === i); return { n, c: L.length, v: sy(L) }; }),
      faixa: fxAtraso,
      perfil: perfis.map((n, i) => { const L = venc.filter((r) => r.u === i); return { n, c: L.length, v: sy(L) }; }),
      zona: ZONAS.map(([, n]) => { const L = venc.filter((r) => r.z === n); return { n, c: L.length, v: sy(L) }; }),
    };
    /* ---- SD: saldo vencido (SDC) ---- */
    const comSd = base.filter((r) => r.sd > 0), prev = comSd.filter((r) => r.t !== 0);
    const SD = {
      sem: !o.temSdc,
      n: comSd.length, v: soma(comSd, (r) => r.sd), k: comSd.reduce((a, r) => a + r.nc, 0), prev: prev.length, prevV: soma(prev, (r) => r.sd),
      fx: FX.map((n, i) => { const L = base.filter((r) => r.x === i); return { n, c: L.length, v: soma(L, (r) => r.sd), k: L.reduce((a, r) => a + r.nc, 0), V: L.filter((r) => r.t === 0).length }; }),
      ck: CK.map((_, i) => { const L = venc.filter((r) => r.ck === i); return { c: L.length, s: sy(L), d: soma(L, (r) => r.sd) }; }),
      top: prev.slice().sort((a, b) => b.sd - a.sd).slice(0, 10).map((r) => ({ l: r.l, c: r.c, k: r.k, v: r.sd, q: r.nc, st: STN[r.t] })),
    };
    /* ---- DATA: vencidas (data.json) ---- */
    const DATA = venc.map((r) => {
      const e = extra.get(r.l) || {};
      return { l: r.l, c: r.c, z: r.z, k: r.k, cl: clas.get(r.l) || "SEM CLASSIFICAÇÃO", b: e.b || "", a: e.a || "", s: r.s, e: e.e || "", q: r.u,
        f: r.f || 0, p: r.p, y: r.y, v: r.v, d: r.d, sd: r.sd, nc: r.nc, mu: r.mu, ju: r.ju, x: r.x, ck: r.ck, ...(r.tt ? { tt: 1 } : {}) };
    });
    /* ---- DATA2: com saldo SDC (sdc.json) ---- */
    const DATA2 = comSd.slice().sort((a, b) => b.sd - a.sd).map((r) => ({ l: r.l, c: r.c, z: r.z, k: r.k, s: r.s, t: r.t, f: r.f || 0, v: r.v, y: r.y,
      sd: r.sd, nc: r.nc, mu: r.mu, ju: r.ju, x: r.x, ck: r.ck, ...(r.tt ? { tt: 1 } : {}) }));
    return { D, SD, DATA, DATA2 };
  }

  global.BasesExcel = { montar, zipEntradas, lerAba, lerShared, caminhosAbas, agregar, PER_PADRAO,
    util: { ZONAS, zonaNome, STATUS, FX, CK, num, r2, iso, faixaAtraso, fxIdx, TOL } };
})(typeof window !== "undefined" ? window : globalThis);
