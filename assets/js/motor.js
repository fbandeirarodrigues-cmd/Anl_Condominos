/* motor.js — lê as bases da pasta conectada e monta uma linha por potencial condomínio.

   Bases (reconhecidas pelo nome da pasta ou pelo cabeçalho, em qualquer subpasta):
   - Base de matrículas  Base_Mat.*.xlsx ou xlsx numa pasta com "Matrículas" no nome (a mais recente): FONTE da identificação.
       NUM_LIGACAO, NOM_CLIENTE, CATEGORIA, Eco_total, VALIDA_DOC, SUPERINTENDENCIA (ou SUP), CIDADE, NOM_BAIRRO,
       SUB_CATEGORIA, UTILIZACAO, MACROCLUSTER.MACRO CLUSTER, MACROCLUSTER.CURVA CLIENTE, NUM_MEDIDOR,
       mMÉDIA_FAT_LIQ_TT, mMÉDIA_ARREC_F.
   - Arrecadação mensal  "AA.MM - Acomp. de Arrecadação*.csv" (vários arquivos por mês são somados: R1 + R4).
   - Fatura de ciclo     "Fatura de ciclo MM-AAAA*.csv" (vários arquivos por ciclo; só Situacao Conta = LIBERADA).
   - Saldo de contas     "Saldo de contas - Vencido*.xlsx" (opcional).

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
    return /\.xlsx$/i.test(nome) && !nome.startsWith("~$") && (/^base[\s_.-]*mat/i.test(nome) || /(^|\/)[^/]*matr[ií]cula[^/]*\//i.test(c) || /(^|\/)bd[\s_-]*matr[^/]*\//i.test(c));
  }
  function ehSdcXlsx(caminho) {
    const c = String(caminho).replace(/\\/g, "/"), nome = c.split("/").pop();
    return /\.xlsx$/i.test(nome) && !nome.startsWith("~$") && (/^(sdc|saldo[\s_-]*de[\s_-]*contas)/i.test(nome) || /(^|\/)sdc[^/]*\//i.test(c));
  }
  function ehAjustes(caminho) { return /(^|\/)ajustes_condominios\.json$/i.test(String(caminho).replace(/\\/g, "/")); }
  function candidato(it) {
    const n = nomeArq(it);
    return !n.startsWith("~$") && (/\.(csv|txt)$/i.test(n) || ehBdXlsx(it.nome) || ehSdcXlsx(it.nome) || !!(global.Carteira && global.Carteira.eh(it.nome)));
  }
  async function identificar(arquivos) {
    const arr = [], fat = [], sdc = [], bd = [];
    for (const it of arquivos) {
      const nome = nomeArq(it);
      if (nome.startsWith("~$")) continue;
      if (/\.xlsx$/i.test(nome)) { if (global.Carteira && global.Carteira.eh(it.nome)) continue; if (ehBdXlsx(it.nome)) bd.push({ it }); else if (ehSdcXlsx(it.nome)) sdc.push({ it, tipo: "xlsx" }); continue; }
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
      car: global.Carteira ? global.Carteira.identificar(arquivos) : [], // Carteira Executiva (carteira.js): o mais recente de cada tipo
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
    if (!id.bd.length) throw new Error("não encontrei a base de matrículas (arquivo Base_Mat...xlsx)");
    // todos os meses de arrecadação da pasta (até os 13 mais recentes) e os ciclos de fatura depois do 1º mês:
    // a janela de 3 meses é escolhida depois, na tela (Motor.janela), sem ler a pasta de novo
    const T = [...new Set(id.arr.map((x) => x.mes))].sort().slice(-13);
    const arrUsa = id.arr.filter((x) => T.includes(x.mes));
    const CIC = T.length ? [...new Set(id.fat.map((x) => x.ciclo))].filter((c) => c > T[0]).sort() : [];
    const fatUsa = id.fat.filter((x) => CIC.includes(x.ciclo));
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

    /* 2) arrecadação: pagamentos válidos com Data Crédito no mês do arquivo, guardados por mês */
    const pg = new Map(), corteM = T.map(() => "");
    const novoPg = () => ({ pm: 0, vm: T.map(() => 0), pr: {}, rp: T.map(() => 0), nfs: T.map(() => null), nm: "" });
    for (let j = 0; j < arrUsa.length; j++) {
      const a = arrUsa[j], h = a.h.cab, bit = T.indexOf(a.mes);
      const iL = col(h, "Nº Ligação"), iDc = col(h, "Data Crédito"), iVa = col(h, "Val. Autenticado"), iS = col(h, "Situação Pagto"),
        iCli = col(h, "Cliente"), iMes = col(h, "Mês"), iAno = col(h, "Ano"), iN = col(h, "Nº Nota");
      if ([iL, iDc, iVa, iS].some((i) => i < 0)) throw new Error('o arquivo "' + nomeArq(a.it) + '" não tem as colunas esperadas da arrecadação');
      await lerCsv(blobs.arr[j], a.h, (f) => {
        const l = String(f[iL] || "").trim(); if (!U.has(l)) return;
        const va = num(f[iVa]); if (!(va > 0) || !VALIDO.has(String(f[iS]).trim().toLowerCase())) return;
        const dc = data(f[iDc]); if (dc.slice(0, 7) !== a.mes) return;
        if (dc > corteM[bit] && dc <= hoje) corteM[bit] = dc;
        let o = pg.get(l); if (!o) { o = novoPg(); pg.set(l, o); }
        o.pm |= 1 << bit; o.vm[bit] += va;
        if (iCli >= 0 && !o.nm) o.nm = String(f[iCli] || "").trim();
        const ref = iAno >= 0 && iMes >= 0 ? String(f[iAno]).trim() + "-" + p2(+f[iMes]) : "";
        if (CIC.includes(ref)) { const v = o.pr[ref] || (o.pr[ref] = T.map(() => 0)); v[bit] += va; }
        if (ref && ref < a.mes) { // pendências: referências anteriores pagas no mês
          o.rp[bit] += va;
          const nota = iN >= 0 ? String(f[iN] || "").trim() : "";
          if (nota && nota !== "0") (o.nfs[bit] || (o.nfs[bit] = new Set())).add(nota);
        }
      }, avanca("Lendo a arrecadação de " + MESES[+a.mes.slice(5) - 1] + "/" + a.mes.slice(2, 4) + "...", 0));
      feito += blobs.arr[j].size;
    }

    /* 3) faturas de todos os ciclos */
    const fats = new Map(CIC.map((c) => [c, new Map()])); let pendentes = 0;
    for (let j = 0; j < fatUsa.length; j++) {
      const F = fatUsa[j], h = F.h.cab, mapa = fats.get(F.ciclo);
      const fL = col(h, "N. da Ligacao"), fV = col(h, "Valor Parcela"), fVe = col(h, "Data de Vencimento"), fSc = col(h, "Situacao Conta"),
        fEnd = col(h, "Endereco Ligacao"), fSl = col(h, "Situacao Ligacao");
      if ([fL, fV, fVe].some((i) => i < 0)) throw new Error('a Fatura de ciclo "' + nomeArq(F.it) + '" não tem as colunas esperadas');
      await lerCsv(blobs.fat[j], F.h, (f) => {
        const l = String(f[fL] || "").trim(); if (!U.has(l)) return;
        if (fSc >= 0 && f[fSc] && norm(f[fSc]) !== "liberada") { if (F.ciclo === CIC[CIC.length - 1]) pendentes++; return; }
        let o = mapa.get(l); if (!o) { o = { s: 0, v: "", en: fEnd >= 0 ? String(f[fEnd] || "").trim() : "", sl: fSl >= 0 ? String(f[fSl] || "").trim() : "" }; mapa.set(l, o); }
        o.s += num(f[fV]); const v = data(f[fVe]); if (v > o.v) o.v = v;
      }, avanca("Lendo a fatura do ciclo " + F.ciclo.slice(5) + "/" + F.ciclo.slice(0, 4) + "...", 0));
      feito += blobs.fat[j].size;
    }

    /* 4) saldo de contas vencido (opcional): foto do dia, só vale para a janela que termina no mês mais recente */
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
    /* 4b) Carteira Executiva (opcional): responsável de cada condomínio [executivo GC Privado, analista judicial, faturão] */
    let EX = {}, carArqs = [], carMotivo = "";
    if (global.Carteira && id.car.length) {
      const c = await global.Carteira.ler(id.car, { lerArquivo: arquivo, aceita: (l) => U.has(l), prog });
      EX = c.ex; carArqs = c.arqs; carMotivo = c.motivo;
    }
    prog("Calculando...", 0.995);

    /* 5) uma linha por ligação, com os dados brutos por mês (raw); Motor.janela preenche os campos da janela escolhida */
    const L = [];
    for (const [l, b] of U) {
      const o = pg.get(l), s0 = sdc.get(l);
      let en = "", sl = ""; const fat = {};
      CIC.forEach((c) => { const fa = fats.get(c).get(l); if (!fa) return; fat[c] = [r2(fa.s), fa.v]; if (fa.en) en = fa.en; if (fa.sl) sl = fa.sl; });
      L.push(Object.assign(b, { en, sl, ex: EX[l] || null, tt: o && o.nm && norm(o.nm) !== norm(b.c) ? 1 : 0,
        raw: { pm: o ? o.pm : 0, vm: o ? o.vm.map(r2) : [], pr: o ? o.pr : {}, rp: o ? o.rp.map(r2) : [], nf: o ? o.nfs.map((s) => (s ? s.size : 0)) : [], fat,
          sd: s0 && s0.sd > 0 ? [r2(s0.sd), Math.round(s0.nc), r2(s0.mu), r2(s0.ju)] : null } }));
    }

    const md = (it) => (it.modificado ? dia(new Date(it.modificado)) : "");
    const ult = T[T.length - 1];
    const per = {
      hoje, todos: T, ciclos: CIC, corteM, temSdc: sdcOk, sdcData, sdcMotivo, pendentes,
      arqMes: Object.fromEntries(T.map((m) => [m, arrUsa.filter((x) => x.mes === m).map((x) => nomeArq(x.it))])),
      arqCic: Object.fromEntries(CIC.map((c) => [c, fatUsa.filter((x) => x.ciclo === c).map((x) => nomeArq(x.it))])),
      bd: { nome: nomeArq(BD.it), mod: md(BD.it), total: bm.total, leste: bm.leste, semSup: bm.semSup, semDoc: bm.semDoc },
      // arquivos lidos, com a data de gravação (para a faixa "Atualizar bases")
      bases: {
        bd: [{ nome: nomeArq(BD.it), mod: BD.it.modificado ? +new Date(BD.it.modificado) : 0 }],
        arr: id.arr.map((x) => ({ nome: nomeArq(x.it), mes: x.mes, mod: x.it.modificado ? +new Date(x.it.modificado) : 0 })),
        fat: id.fat.map((x) => ({ nome: nomeArq(x.it), ciclo: x.ciclo, mod: x.it.modificado ? +new Date(x.it.modificado) : 0 })),
        sdc: S ? [{ nome: nomeArq(S.it), mod: S.it.modificado ? +new Date(S.it.modificado) : 0 }] : [],
        car: global.Carteira ? global.Carteira.resumoArqs(id.car) : [],
      },
      arqs: [
        { tipo: "bd", rot: "Base de matrículas", nome: nomeArq(BD.it), mod: md(BD.it) },
        ...(ult ? [{ tipo: "arr", rot: "Arrecadação " + AB[+ult.slice(5) - 1], nome: arrUsa.filter((x) => x.mes === ult).map((x) => nomeArq(x.it)).join(", "),
          mod: arrUsa.filter((x) => x.mes === ult).map((x) => md(x.it)).sort()[0] || "", mes: ult, diario: 1 }] : []),
        ...(CIC.length ? [{ tipo: "fat", rot: "Faturamento " + CIC[CIC.length - 1].slice(5) + "/" + CIC[CIC.length - 1].slice(2, 4),
          nome: fatUsa.filter((x) => x.ciclo === CIC[CIC.length - 1]).map((x) => nomeArq(x.it)).join(", "), mod: fatUsa.filter((x) => x.ciclo === CIC[CIC.length - 1]).map((x) => md(x.it)).sort()[0] || "", diario: 1 }] : []),
        { tipo: "sdc", rot: "Saldo de contas", nome: S ? nomeArq(S.it) : "", mod: S ? md(S.it) : "", diario: 1 },
      ],
      fontes: [BD, ...arrUsa, ...fatUsa].concat(S ? [S] : []).map((x) => nomeArq(x.it)).concat(carArqs), car: carArqs, carMotivo,
    };
    prog("Pronto.", 1);
    return { per, L };
  }

  /* ---------------- janela de 3 meses ---------------- */
  // meses que podem ser o "mês atual" da janela: têm os 2 meses anteriores na pasta (com menos de 3 meses, só o último)
  function atuaisPossiveis(per) {
    const T = per.todos;
    if (T.length < 3) return T.length ? [T.length - 1] : [];
    return T.map((m, i) => (i >= 2 && T[i - 1] === mesAnt(m) && T[i - 2] === mesAnt(T[i - 1]) ? i : -1)).filter((i) => i >= 0);
  }
  const ultimoDia = (ym) => { const [a, m] = ym.split("-").map(Number); return ym + "-" + p2(new Date(Date.UTC(a, m, 0)).getUTCDate()); };
  /* Preenche em cada linha os campos da janela que termina em per.todos[fi] e devolve a descrição da janela.
     Janela no mês mais recente: posição = hoje, com Saldo de contas. Janela no passado: posição = último dia do mês atual,
     sem Saldo de contas (é foto de hoje); vencida = vencimento até esse dia; pago = créditos até o fim do mês atual. */
  function janela(res, fi) {
    const per = res.per, T = per.todos;
    if (!T.length) { res.L.forEach((x) => Object.assign(x, { pm: 0, vm: [], rp: 0, nf: 0, fr: [], ab: 0, sd: 0, nc: 0, mu: 0, ju: 0, dv: 0, ft: 0 })); return { meses: [], nomes: [], abrev: [], refs: [], ciclos: [], passado: false, temSdc: false, corte: "", pos: per.hoje, fim: -1, faltamFat: [] }; }
    if (fi == null || fi < 0 || fi >= T.length) fi = T.length - 1;
    const W = [T[fi]]; while (W.length < 3 && T.indexOf(mesAnt(W[0])) >= 0) W.unshift(mesAnt(W[0]));
    const iW = W.map((m) => T.indexOf(m)), fim = W[W.length - 1], ultimo = fi === T.length - 1;
    const pos = ultimo ? per.hoje : ultimoDia(fim);
    const REFS = ultimo ? per.ciclos.filter((c) => c > W[0]).slice(0, 3) : per.ciclos.filter((c) => c > W[0] && c <= fim);
    const esperados = []; for (let c = mesSeg(W[0]); c <= fim; c = mesSeg(c)) esperados.push(c);
    const usaSdc = ultimo && per.temSdc;
    for (const x of res.L) {
      const r = x.raw;
      let pm = 0; iW.forEach((k, i) => { if (r.pm & (1 << k)) pm |= 1 << i; });
      let ab = 0;
      const fr = REFS.map((c) => {
        const f = r.fat[c]; if (!f) return [null, "", 0, 5, []];
        // pagamentos desta referência (colunas Mês e Ano da arrecadação), em qualquer mês até o fim da janela
        const pr = r.pr[c], pago = pr ? pr.reduce((a, v, k) => a + (k <= fi ? v : 0), 0) : 0;
        const pe = pr ? pr.map((v, k) => [T[k], r2(v)]).filter((p, k) => k <= fi && p[1] > 0) : [];
        const y = r2(Math.max(0, f[0] - pago)), v = f[1];
        const t = f[0] <= TOL ? 4 : y <= TOL ? 3 : ultimo ? (v < pos ? 0 : v === pos ? 1 : 2) : (v && v <= pos ? 0 : 2);
        if (t === 0) ab += y;
        return [f[0], v, y, t, pe];
      });
      const s = usaSdc && r.sd ? r.sd : null, sd = s ? s[0] : 0;
      Object.assign(x, { pm, vm: iW.map((k) => r.vm[k] || 0), rp: r.rp[fi] || 0, nf: r.nf[fi] || 0, fr, ab: r2(ab),
        sd, nc: s ? s[1] : 0, mu: s ? s[2] : 0, ju: s ? s[3] : 0, dv: r2(Math.max(sd, ab)), ft: r2(fr.reduce((a, f) => a + (f[0] || 0), 0)) });
    }
    const c = ultimo ? per.corteM[fi] : pos;
    return { meses: W, nomes: W.map((m) => MESES[+m.slice(5) - 1]), abrev: W.map((m) => AB[+m.slice(5) - 1]), refs: REFS.map((c) => c.slice(5) + "/" + c.slice(2, 4)), ciclos: REFS,
      passado: !ultimo, temSdc: usaSdc, corte: c ? c.slice(8, 10) + "/" + c.slice(5, 7) : "", pos, fim: fi, faltamFat: esperados.filter((c) => !per.ciclos.includes(c)) };
  }

  /* chave de cache: arquivos usados + dia. Subir "cdN" quando montar() passar a devolver algo diferente. */
  async function assinatura(arquivos, hoje) {
    const id = await identificar(arquivos);
    const it = [...id.bd.slice(0, 1), ...id.arr, ...id.fat, ...id.sdc.slice(0, 1), ...id.car].map((x) => x.it);
    const h = hoje || new Date();
    return [dia(h), "cd6"].concat(it.map((i) => [i.nome, i.tamanho, i.modificado && +new Date(i.modificado)].join(":"))).join("|");
  }

  global.Motor = { montar, janela, atuaisPossiveis, mesAnt, mesSeg, identificar, assinatura, candidato, ehAjustes, ehBdXlsx, ehSdcXlsx, MESES, AB };
})(typeof window !== "undefined" ? window : globalThis);
