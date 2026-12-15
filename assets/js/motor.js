/* motor.js — lê as bases da pasta conectada e monta uma linha por potencial condomínio.

   Bases (reconhecidas pelo nome da pasta ou pelo cabeçalho, em qualquer subpasta):
   - Base de matrículas  BD_MATRICULAS\Base_Mat.*.xlsx (a mais recente): FONTE da identificação.
       NUM_LIGACAO, NOM_CLIENTE, CATEGORIA, Eco_total, VALIDA_DOC, SUPERINTENDENCIA (ou SUP), CIDADE, NOM_BAIRRO,
       SUB_CATEGORIA, UTILIZACAO, MACROCLUSTER.MACRO CLUSTER, MACROCLUSTER.CURVA CLIENTE, NUM_MEDIDOR,
       mMÉDIA_FAT_LIQ_TT, mMÉDIA_ARREC_F.
   - Arrecadação mensal  "AA.MM - Acomp. de Arrecadação*.csv" (vários arquivos por mês são somados: R1 + R4).
   - Fatura de ciclo     "Fatura de ciclo MM-AAAA*.csv" (vários arquivos por ciclo; só Situacao Conta = LIBERADA).
   - Saldo de contas     "SDC - Att\Saldo de contas - Vencido*.xlsx" (opcional).

   Universo: Superintendência LESTE e classificação de assets/js/classificacao.js (Residencial/Comercial, Eco_total ≥ 10).
   Também volta quem tem nome de condomínio (termo forte) fora do critério: oportunidade cadastral.
   Pagamentos, faturas e saldo só são guardados para essas ligações. Regras de pagamento iguais às do Anl_Pagantes
   (docs/REGRAS.md). A tela calcula visões e recuperação a partir das linhas (a retroalimentação muda o universo na hora).

   Uso: const r = await Motor.montar(arquivos, (texto, fracao) => {}, { hoje: Date });
        r = { per: {...}, L: [linhas] }
   Funciona no navegador e no Node 22 (Blob, TextDecoderStream, DecompressionStream). */
(function (global) {
  "use strict";
  const BE = global.BasesExcel, C = global.Classificacao;
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const AB = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const VALIDO = new Set(["quitada", "quitada a maior", "quitada a menor"]);
  const TOL = 0.5;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const p2 = (n) => String(n).padStart(2, "0");
  const r2 = (v) => Math.round(v * 100) / 100;
  const mesSeg = (ym) => { let [a, m] = ym.split("-").map(Number); m++; if (m > 12) { m = 1; a++; } return a + "-" + p2(m); };
  const mesAnt = (ym) => { let [a, m] = ym.split("-").map(Number); m--; if (!m) { m = 12; a--; } return a + "-" + p2(m); };
  const dia = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const nomeArq = (it) => String(it.nome).split("/").pop();

  /* ---------------- CSV ---------------- */
  async function amostra(arquivo, n) { return new Uint8Array(await arquivo.slice(0, n || 65536).arrayBuffer()); }
  function codificacao(b) {
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return "utf-8";
    try { new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, Math.max(0, b.length - 4))); return "utf-8"; }
    catch (e) { return "windows-1252"; }
  }
  function campos(linha, sep) {
    if (linha.indexOf('"') < 0) return linha.split(sep);
    const out = []; let cur = "", q = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (q) { if (ch === '"') { if (linha[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  async function cabecalho(arquivo) {
    const b = await amostra(arquivo), enc = codificacao(b);
    const t = new TextDecoder(enc).decode(b).replace(/^﻿/, "");
    const L = t.split(/\r?\n/);
    let i = 0, sep = ";";
    const m = /^"?sep=(.)"?$/i.exec(L[0] || ""); if (m) { sep = m[1]; i = 1; }
    else if ((L[0] || "").split(";").length < 3 && (L[0] || "").split(",").length > 3) sep = ",";
    return { enc, sep, pular: i, cab: campos(L[i] || "", sep).map(norm), linhas: L.slice(i + 1, i + 40).filter(Boolean).map((x) => campos(x, sep)) };
  }
  async function lerCsv(arquivo, info, aoLinha, aoBytes) {
    const r = arquivo.stream().pipeThrough(new TextDecoderStream(info.enc)).getReader();
    let buf = "", n = 0, lidos = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (value) { buf += value; lidos += value.length; }
      let i = 0;
      for (;;) {
        const j = buf.indexOf("\n", i); if (j < 0) break;
        let ln = buf.slice(i, j); i = j + 1;
        if (ln.endsWith("\r")) ln = ln.slice(0, -1);
        n++;
        if (n <= info.pular + 1 || !ln) continue;
        aoLinha(campos(ln, info.sep));
      }
      buf = buf.slice(i);
      if (aoBytes) aoBytes(Math.min(lidos, arquivo.size), arquivo.size);
      if (done) { if (buf && n >= info.pular + 1) aoLinha(campos(buf.replace(/\r$/, ""), info.sep)); break; }
    }
  }
  const col = (cab, ...nomes) => { for (const n of nomes) { const i = cab.indexOf(norm(n)); if (i >= 0) return i; } return -1; };
  const num = (s) => { if (typeof s === "number") return s; s = String(s || "").trim(); if (!s || s === "-") return 0; return +(s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".") : s) || 0; };
  const data = (s) => {
    s = String(s || "").trim(); let m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); if (m) return m[3] + "-" + m[2] + "-" + m[1];
    m = /^(\d{4})[\/-](\d{2})[\/-](\d{2})/.exec(s); return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  };
  const ligTxt = (v) => typeof v === "number" ? String(Math.round(v)) : String(v == null ? "" : v).trim().replace(/\.0+$/, "");

  /* ---------------- identificar os arquivos ---------------- */
  function ehBdXlsx(caminho) {
    const c = String(caminho).replace(/\\/g, "/"), nome = c.split("/").pop();
    return /\.xlsx$/i.test(nome) && !nome.startsWith("~$") && (/^base[\s_.-]*mat/i.test(nome) || /(^|\/)bd[\s_-]*matr[^/]*\//i.test(c));
  }
  function ehSdcXlsx(caminho) {
    const c = String(caminho).replace(/\\/g, "/"), nome = c.split("/").pop();
    return /\.xlsx$/i.test(nome) && !nome.startsWith("~$") && (/^(sdc|saldo[\s_-]*de[\s_-]*contas)/i.test(nome) || /(^|\/)sdc[^/]*\//i.test(c));
  }
  function ehAjustes(caminho) { return /(^|\/)ajustes_condominios\.json$/i.test(String(caminho).replace(/\\/g, "/")); }
  function candidato(it) {
    const n = nomeArq(it);
    return !n.startsWith("~$") && (/\.(csv|txt)$/i.test(n) || ehBdXlsx(it.nome) || ehSdcXlsx(it.nome));
  }
  async function identificar(arquivos) {
    const arr = [], fat = [], sdc = [], bd = [];
    for (const it of arquivos) {
      const nome = nomeArq(it);
      if (nome.startsWith("~$")) continue;
      if (/\.xlsx$/i.test(nome)) { if (ehBdXlsx(it.nome)) bd.push({ it }); else if (ehSdcXlsx(it.nome)) sdc.push({ it, tipo: "xlsx" }); continue; }
      if (!/\.(csv|txt)$/i.test(nome)) continue;
      let h; try { h = await cabecalho(it.arquivo); } catch (e) { continue; }
      const c = h.cab;
      if (c.includes("valautenticado") && c.includes("datacredito")) {
        const iC = c.indexOf("datacredito"), cont = {};
        h.linhas.forEach((l) => { const d = data(l[iC]); if (d) cont[d.slice(0, 7)] = (cont[d.slice(0, 7)] || 0) + 1; });
        let mes = Object.keys(cont).sort((a, b) => cont[b] - cont[a])[0];
        const mn = /(\d{2})\.(\d{2})\s*-/.exec(nome); if (!mes && mn) mes = "20" + mn[1] + "-" + mn[2];
        if (mes) arr.push({ it, h, mes });
      } else if (c.includes("valorparcela") && c.includes("referenciadeleitura")) {
        const iR = c.indexOf("referenciadeleitura"), r0 = h.linhas.map((l) => /^(\d{1,2})\/(\d{4})$/.exec(String(l[iR] || "").trim())).find(Boolean);
        const mn = /(\d{1,2})-(\d{4})/.exec(nome);
        const ciclo = r0 ? r0[2] + "-" + p2(r0[1]) : mn ? mn[2] + "-" + p2(mn[1]) : null;
        if (ciclo) fat.push({ it, h, ciclo });
      } else if (c.includes("numligacao") && c.includes("saldototal")) sdc.push({ it, h, tipo: "csv" });
    }
    const recente = (L, k) => { const m = new Map(); L.forEach((x) => { const o = m.get(k(x)); if (!o || (x.it.modificado || 0) > (o.it.modificado || 0)) m.set(k(x), x); }); return [...m.values()]; };
    const base = (x) => nomeArq(x.it).toLowerCase();
    const maisNovo = (a, b) => (b.it.modificado || 0) - (a.it.modificado || 0);
    return {
      arr: recente(arr, (x) => x.mes + "|" + base(x)).sort((a, b) => a.mes.localeCompare(b.mes) || base(a).localeCompare(base(b))),
      fat: recente(fat, (x) => x.ciclo + "|" + base(x)).sort((a, b) => a.ciclo.localeCompare(b.ciclo) || base(a).localeCompare(base(b))),
      bd: bd.sort(maisNovo), sdc: sdc.sort(maisNovo),
    };
  }

  /* ---------------- leitura da Base_Mat ---------------- */
  // colunas por nome (cabeçalho normalizado); aceita variações
  const BD_COLS = {
    l: ["NUM_LIGACAO", "NUM LIGACAO", "LIGACAO"], c: ["NOM_CLIENTE", "NOME_CLIENTE", "NOME CLIENTE", "CLIENTE"],
    cat: ["CATEGORIA"], eco: ["Eco_total", "ECO_TOTAL", "ECONOMIAS"], doc: ["VALIDA_DOC", "VALIDA DOC"],
    sup: ["SUPERINTENDENCIA", "SUP"], ci: ["CIDADE"], ba: ["NOM_BAIRRO", "BAIRRO"], sub: ["SUB_CATEGORIA"], ut: ["UTILIZACAO"],
    mc: ["MACROCLUSTER.MACRO CLUSTER", "MACRO CLUSTER"], cu: ["MACROCLUSTER.CURVA CLIENTE", "CURVA CLIENTE"], md: ["NUM_MEDIDOR"],
    fm: ["mMÉDIA_FAT_LIQ_TT", "MEDIA_FAT_LIQ_TT"], am: ["mMÉDIA_ARREC_F", "MEDIA_ARREC_F"],
  };
  async function lerBaseMat(blob, aoBytes) {
    const ent = await BE.zipEntradas(blob), abas = await BE.caminhosAbas(blob, ent), sst = await BE.lerShared(blob, ent);
    const out = new Map(); let mp = null, total = 0, leste = 0;
    const txt = (o, k) => (mp[k] ? String(o[mp[k]] == null ? "" : o[mp[k]]).trim() : "");
    await BE.lerAba(blob, ent, sst, Object.values(abas)[0], null, (o) => {
      if (!mp) {
        const m = {}; Object.entries(o).forEach(([cl, v]) => { m[norm(v)] = cl; });
        const ach = (lista) => { for (const n of lista) if (m[norm(n)]) return m[norm(n)]; return null; };
        const t = {}; Object.entries(BD_COLS).forEach(([k, lista]) => { t[k] = ach(lista); });
        if (t.l && t.c && t.cat && t.eco) mp = t;
        return;
      }
      const l = ligTxt(o[mp.l]); if (!l) return;
      total++;
      if (mp.sup && txt(o, "sup").toUpperCase() !== "LESTE") return;
      leste++;
      const nome = txt(o, "c"), cat = txt(o, "cat"), eco = num(o[mp.eco]), doc = txt(o, "doc");
      const k = C.classificar({ nome, categoria: cat, eco, doc });
      if (!k.dentro && k.indicio !== "SIM - forte") return; // fora do critério e sem nome de condomínio: não interessa
      out.set(l, { l, c: nome, cat, eco, doc, ci: txt(o, "ci"), ba: txt(o, "ba"), sub: txt(o, "sub"), ut: txt(o, "ut"),
        mc: txt(o, "mc"), cu: txt(o, "cu"), md: txt(o, "md"), fm: r2(num(o[mp.fm])), am: r2(num(o[mp.am])),
        p: k.prob, mo: k.chave || "", ind: k.indicio, fo: k.dentro ? "" : k.fora });
    }, aoBytes);
    if (!mp) throw new Error("a Base_Mat não tem as colunas NUM_LIGACAO, NOM_CLIENTE, CATEGORIA e Eco_total");
    return { lig: out, total, leste, semSup: !mp.sup, semDoc: !mp.doc };
  }

  /* ---------------- montar ---------------- */
  async function montar(arquivos, aoProgresso, opcoes) {
    const prog = aoProgresso || (() => {}), op = opcoes || {};
    const arquivo = async (it) => (op.lerArquivo ? op.lerArquivo(it) : it.arquivo);
    prog("Identificando as bases da pasta...", 0);
    const id = await identificar(arquivos);
    if (!id.bd.length) throw new Error("não encontrei a base de matrículas (BD_MATRICULAS\\Base_Mat...xlsx)");
    const W = [];
    if (id.arr.length) { W.push(id.arr[id.arr.length - 1].mes); while (W.length < 3 && id.arr.some((x) => x.mes === mesAnt(W[0]))) W.unshift(mesAnt(W[0])); }
    const arrUsa = id.arr.filter((x) => W.includes(x.mes));
    const REFS = W.length ? [...new Set(id.fat.map((x) => x.ciclo))].filter((c) => c >= mesSeg(W[0])).slice(0, 3) : [];
    const fatUsa = id.fat.filter((x) => REFS.includes(x.ciclo));
    const S = id.sdc[0] || null, BD = id.bd[0];
    const hojeD = op.hoje || new Date(), hoje = dia(hojeD);

    const blobs = { bd: await arquivo(BD.it), arr: await Promise.all(arrUsa.map((x) => arquivo(x.it))), fat: await Promise.all(fatUsa.map((x) => arquivo(x.it))),
      sdc: S ? await Promise.resolve().then(() => arquivo(S.it)).catch(() => null) : null };
    const total = blobs.bd.size + blobs.arr.reduce((a, b) => a + b.size, 0) + blobs.fat.reduce((a, b) => a + b.size, 0) + (blobs.sdc ? blobs.sdc.size : 0) || 1;
    let feito = 0; const avanca = (t, tam) => (l, tt) => prog(t, Math.min(0.99, (feito + (tam ? tam * l / (tt || 1) : l)) / total));

    /* 1) Base_Mat: universo e classificação */
    const bm = await lerBaseMat(blobs.bd, avanca("Lendo a base de matrículas...", blobs.bd.size));
    feito += blobs.bd.size;
    const U = bm.lig;
    if (!U.size) throw new Error("nenhuma ligação da Leste atende ao critério de condomínio na Base_Mat");

    /* 2) arrecadação: pagamentos válidos com Data Crédito no mês do arquivo */
    const pg = new Map(); let corte = "";
    for (let j = 0; j < arrUsa.length; j++) {
      const a = arrUsa[j], h = a.h.cab, bit = W.indexOf(a.mes);
      const iL = col(h, "Nº Ligação"), iDc = col(h, "Data Crédito"), iVa = col(h, "Val. Autenticado"), iS = col(h, "Situação Pagto"),
        iCli = col(h, "Cliente"), iMes = col(h, "Mês"), iAno = col(h, "Ano"), iN = col(h, "Nº Nota");
      if ([iL, iDc, iVa, iS].some((i) => i < 0)) throw new Error('o arquivo "' + nomeArq(a.it) + '" não tem as colunas esperadas da arrecadação');
      await lerCsv(blobs.arr[j], a.h, (f) => {
        const l = String(f[iL] || "").trim(); if (!U.has(l)) return;
        const va = num(f[iVa]); if (!(va > 0) || !VALIDO.has(String(f[iS]).trim().toLowerCase())) return;
        const dc = data(f[iDc]); if (dc.slice(0, 7) !== a.mes) return;
        if (dc > corte && dc <= hoje) corte = dc;
        let o = pg.get(l); if (!o) { o = { pm: 0, vm: W.map(() => 0), pr: {}, rp: 0, nfs: null, nm: "" }; pg.set(l, o); }
        o.pm |= 1 << bit; o.vm[bit] += va;
        if (iCli >= 0 && !o.nm) o.nm = String(f[iCli] || "").trim();
        const ref = iAno >= 0 && iMes >= 0 ? String(f[iAno]).trim() + "-" + p2(+f[iMes]) : "";
        if (REFS.includes(ref)) o.pr[ref] = (o.pr[ref] || 0) + va;
        if (bit === W.length - 1 && ref && ref < a.mes) { // pendências pagas no mês mais recente
          o.rp += va;
          const nota = iN >= 0 ? String(f[iN] || "").trim() : "";
          if (nota && nota !== "0") (o.nfs || (o.nfs = new Set())).add(nota);
        }
      }, avanca("Lendo a arrecadação de " + MESES[+a.mes.slice(5) - 1] + "...", 0));
      feito += blobs.arr[j].size;
    }

    /* 3) faturas dos ciclos da janela */
    const fats = new Map(REFS.map((c) => [c, new Map()])); let pendentes = 0;
    for (let j = 0; j < fatUsa.length; j++) {
      const F = fatUsa[j], h = F.h.cab, mapa = fats.get(F.ciclo);
      const fL = col(h, "N. da Ligacao"), fV = col(h, "Valor Parcela"), fVe = col(h, "Data de Vencimento"), fSc = col(h, "Situacao Conta"),
        fEnd = col(h, "Endereco Ligacao"), fSl = col(h, "Situacao Ligacao");
      if ([fL, fV, fVe].some((i) => i < 0)) throw new Error('a Fatura de ciclo "' + nomeArq(F.it) + '" não tem as colunas esperadas');
      await lerCsv(blobs.fat[j], F.h, (f) => {
        const l = String(f[fL] || "").trim(); if (!U.has(l)) return;
        if (fSc >= 0 && f[fSc] && norm(f[fSc]) !== "liberada") { pendentes++; return; }
        let o = mapa.get(l); if (!o) { o = { s: 0, v: "", en: fEnd >= 0 ? String(f[fEnd] || "").trim() : "", sl: fSl >= 0 ? String(f[fSl] || "").trim() : "" }; mapa.set(l, o); }
        o.s += num(f[fV]); const v = data(f[fVe]); if (v > o.v) o.v = v;
      }, avanca("Lendo a fatura do ciclo " + F.ciclo.slice(5) + "/" + F.ciclo.slice(0, 4) + "...", 0));
      feito += blobs.fat[j].size;
    }

    /* 4) saldo de contas vencido (opcional) */
    const sdc = new Map(); let sdcOk = false, sdcMotivo = "", sdcData = "";
    if (S && !blobs.sdc) sdcMotivo = 'não consegui abrir "' + nomeArq(S.it) + '"';
    else if (S) try {
      const pega = (l, o) => { l = ligTxt(l); if (U.has(l)) sdc.set(l, o); };
      if (S.tipo === "xlsx") {
        const ent = await BE.zipEntradas(blobs.sdc), abas = await BE.caminhosAbas(blobs.sdc, ent), sst = await BE.lerShared(blobs.sdc, ent);
        let m = null;
        await BE.lerAba(blobs.sdc, ent, sst, Object.values(abas)[0], null, (o) => {
          if (!m) { const t = {}; Object.entries(o).forEach(([c, v]) => { t[norm(v)] = c; }); if (t.numligacao && t.saldototal) { m = t; sdcOk = true; } return; }
          if (o[m.numligacao] == null) return;
          pega(o[m.numligacao], { sd: num(o[m.saldototal]), nc: num(o[m.contasporcliente]), mu: num(o[m.sumvalormulta]), ju: num(o[m.sumvalorjuros]) });
        }, avanca("Lendo o saldo de contas...", blobs.sdc.size));
      } else {
        sdcOk = true;
        const h = S.h.cab, sL = col(h, "NUM_LIGACAO"), sS = col(h, "Saldo_total"), sN = col(h, "Contas_por_cliente"), sM = col(h, "SumVALOR_MULTA"), sJ = col(h, "SumVALOR_JUROS");
        await lerCsv(blobs.sdc, S.h, (f) => pega(f[sL], { sd: num(f[sS]), nc: sN >= 0 ? num(f[sN]) : 0, mu: sM >= 0 ? num(f[sM]) : 0, ju: sJ >= 0 ? num(f[sJ]) : 0 }), avanca("Lendo o saldo de contas...", 0));
      }
      if (!sdcOk) sdcMotivo = '"' + nomeArq(S.it) + '" não tem as colunas NUM_LIGACAO e Saldo_total';
      else { const d = /(\d{2})\.(\d{2})(?:\.(\d{2}))?/.exec(nomeArq(S.it)); sdcData = d && d[3] ? d[3] + "/" + d[2] + "/20" + d[1] : S.it.modificado ? dia(new Date(S.it.modificado)).split("-").reverse().join("/") : ""; }
    } catch (e) { sdcMotivo = 'erro ao ler "' + nomeArq(S.it) + '": ' + (e && e.message || e); sdc.clear(); sdcOk = false; }
    prog("Calculando...", 0.995);

    /* 5) uma linha por ligação */
    const L = [];
    for (const [l, b] of U) {
      const o = pg.get(l), s0 = sdc.get(l), sd = s0 && s0.sd > 0 ? r2(s0.sd) : 0;
      let ab = 0, en = "", sl = "";
      const fr = REFS.map((c) => {
        const fa = fats.get(c).get(l); if (!fa) return [null, "", 0, 5];
        if (!en && fa.en) en = fa.en; if (!sl && fa.sl) sl = fa.sl;
        const f = r2(fa.s), y = r2(Math.max(0, f - ((o && o.pr[c]) || 0))), v = fa.v;
        const t = f <= TOL ? 4 : y <= TOL ? 3 : v < hoje ? 0 : v === hoje ? 1 : 2; // 0 vencida, 1 vence hoje, 2 a vencer, 3 quitada, 4 zerada, 5 sem fatura
        if (t === 0) ab += y;
        return [f, v, y, t];
      });
      L.push(Object.assign(b, {
        pm: o ? o.pm : 0, vm: o ? o.vm.map(r2) : W.map(() => 0), rp: o ? r2(o.rp) : 0, nf: o && o.nfs ? o.nfs.size : 0,
        tt: o && o.nm && norm(o.nm) !== norm(b.c) ? 1 : 0,
        fr, ab: r2(ab), sd, nc: sd > 0 ? Math.round(s0.nc) : 0, mu: s0 ? r2(s0.mu) : 0, ju: s0 ? r2(s0.ju) : 0,
        dv: r2(Math.max(sd, ab)), ft: r2(fr.reduce((a, f) => a + (f[0] || 0), 0)), en, sl,
      }));
    }

    const md = (it) => (it.modificado ? dia(new Date(it.modificado)) : "");
    const per = {
      hoje, meses: W, nomes: W.map((m) => MESES[+m.slice(5) - 1]), abrev: W.map((m) => AB[+m.slice(5) - 1]),
      refs: REFS.map((c) => c.slice(5) + "/" + c.slice(2, 4)), corte: corte ? corte.slice(8, 10) + "/" + corte.slice(5, 7) : "",
      temSdc: sdcOk, sdcData, sdcMotivo, pendentes,
      bd: { nome: nomeArq(BD.it), mod: md(BD.it), total: bm.total, leste: bm.leste, semSup: bm.semSup, semDoc: bm.semDoc },
      arqs: [
        { tipo: "bd", rot: "Base de matrículas", nome: nomeArq(BD.it), mod: md(BD.it) },
        ...(W.length ? [{ tipo: "arr", rot: "Arrecadação " + AB[+W[W.length - 1].slice(5) - 1], nome: arrUsa.filter((x) => x.mes === W[W.length - 1]).map((x) => nomeArq(x.it)).join(", "),
          mod: arrUsa.filter((x) => x.mes === W[W.length - 1]).map((x) => md(x.it)).sort()[0] || "", mes: W[W.length - 1], diario: 1 }] : []),
        ...(REFS.length ? [{ tipo: "fat", rot: "Faturamento " + REFS[REFS.length - 1].slice(5) + "/" + REFS[REFS.length - 1].slice(2, 4),
          nome: fatUsa.filter((x) => x.ciclo === REFS[REFS.length - 1]).map((x) => nomeArq(x.it)).join(", "), mod: fatUsa.filter((x) => x.ciclo === REFS[REFS.length - 1]).map((x) => md(x.it)).sort()[0] || "", diario: 1 }] : []),
        { tipo: "sdc", rot: "Saldo de contas", nome: S ? nomeArq(S.it) : "", mod: S ? md(S.it) : "", diario: 1 },
      ],
      fontes: [BD, ...arrUsa, ...fatUsa].concat(S ? [S] : []).map((x) => nomeArq(x.it)),
    };
    prog("Pronto.", 1);
    return { per, L };
  }

  /* chave de cache: arquivos usados + dia. Subir "cdN" quando montar() passar a devolver algo diferente. */
  async function assinatura(arquivos, hoje) {
    const id = await identificar(arquivos);
    const it = [...id.bd.slice(0, 1), ...id.arr, ...id.fat, ...id.sdc.slice(0, 1)].map((x) => x.it);
    const h = hoje || new Date();
    return [dia(h), "cd1"].concat(it.map((i) => [i.nome, i.tamanho, i.modificado && +new Date(i.modificado)].join(":"))).join("|");
  }

  global.Motor = { montar, identificar, assinatura, candidato, ehAjustes, ehBdXlsx, ehSdcXlsx, MESES, AB };
})(typeof window !== "undefined" ? window : globalThis);
