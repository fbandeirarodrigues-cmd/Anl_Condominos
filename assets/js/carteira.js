/* carteira.js — Carteira Executiva: responsável de cada matrícula (mesma regra do One Page do DRE_ARREC v3.24).

   Arquivos na pasta HOST_BASES\Carteira Executiva (ou em qualquer subpasta, reconhecidos pelo nome); vale o mais recente de cada tipo:
   - "GC Privado….xlsx" (aba Carteira): coluna A = matrícula, D = executivo de contas;
   - "Judicial….xlsx": coluna B = matrícula, C = analista judicial;
   - "Pública….xlsx": coluna A = ligação, C = faturão (ex.: "99 - SECRETARIA DE EDUCAÇÃO SÃO GONÇALO").
   O cabeçalho é procurado pelo nome; se mudar, valem as colunas acima. "Sem Agrupamento" e "ERRO…" ficam em branco.
   Quem não está em nenhum dos 3 arquivos fica sem responsável (em branco).
   Arquivo igual nos painéis Anl_Pagantes e Anl_Condominos. Depende de bases-excel.js (leitor de .xlsx). */
(function (global) {
  "use strict";
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const caminho = (c) => String(c || "").replace(/\\/g, "/");
  const nomeArq = (c) => caminho(c).split("/").pop();

  /* "g" = GC Privado, "j" = Judicial, "p" = Pública; null = não é da Carteira Executiva */
  function tipo(c) {
    const nome = nomeArq(c);
    if (!/\.xlsx$/i.test(nome) || nome.startsWith("~$")) return null;
    const n = norm(nome), naPasta = /carteiraexecutiva/.test(norm(caminho(c).split("/").slice(0, -1).join("/")));
    if (/^judicial/.test(n)) return "j";
    if (/^gcprivado/.test(n) || (naPasta && /privado/.test(n))) return "g";
    if (/^publica/.test(n) || (naPasta && /publica/.test(n))) return "p";
    return null;
  }
  const eh = (c) => !!tipo(c);

  /* o arquivo mais recente de cada tipo: [{ it, tipo }] */
  function identificar(arquivos) {
    const m = {};
    for (const it of arquivos || []) {
      const t = tipo(it.nome); if (!t) continue;
      if (!m[t] || (it.modificado || 0) > (m[t].it.modificado || 0)) m[t] = { it, tipo: t };
    }
    return ["g", "j", "p"].filter((t) => m[t]).map((t) => m[t]);
  }

  // nomes em MAIÚSCULAS viram "Nome Sobrenome" (o faturão da Pública fica como veio)
  const nomeProprio = (s) => (/[a-zà-ú]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(.\-])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()));
  // cabeçalhos aceitos e colunas combinadas (matrícula, responsável)
  const ESP = { g: [["matricula"], ["executivo"], "A", "D"], j: [["matriculaindividual", "matricula"], ["analistas", "analista"], "B", "C"], p: [["numligacao", "matricula"], ["faturao"], "A", "C"] };
  const ligTxt = (v) => (typeof v === "number" ? String(Math.round(v)) : String(v == null ? "" : v).replace(/\D/g, "").replace(/^0+/, ""));

  async function lerUm(blob, t, aceita, saida, aoBytes) {
    const BE = global.BasesExcel;
    const ent = await BE.zipEntradas(blob), abas = await BE.caminhosAbas(blob, ent), sst = await BE.lerShared(blob, ent);
    const nomes = Object.keys(abas), aba = abas[nomes.find((n) => norm(n) === "carteira") || nomes[0]];
    const E = ESP[t], k = { g: 0, j: 1, p: 2 }[t];
    let col = null;
    await BE.lerAba(blob, ent, sst, aba, null, (o) => {
      if (!col) {
        const m = {}; Object.entries(o).forEach(([c, v]) => { m[norm(v)] = c; });
        const a = E[0].map((x) => m[x]).find(Boolean), b = E[1].map((x) => m[x]).find(Boolean);
        if (!a && !b && !Object.values(o).some((v) => /matr|liga|faturao|executivo|analista/.test(norm(v)))) return;
        col = { l: a || E[2], r: b || E[3] };
        return;
      }
      const l = ligTxt(o[col.l]), r = String(o[col.r] == null ? "" : o[col.r]).replace(/\s+/g, " ").trim();
      if (!l || !r || /^(sem agrupamento|erro\b)/i.test(r) || (aceita && !aceita(l))) return;
      const x = saida[l] || (saida[l] = ["", "", ""]);
      if (!x[k]) x[k] = t === "p" ? r : nomeProprio(r);
    }, aoBytes);
    if (!col) throw new Error("não encontrei a coluna da matrícula");
  }

  /* Lê os arquivos escolhidos por identificar(). op: { lerArquivo(it) -> Blob, aceita(ligação) -> bool, prog(texto, fração) }.
     Devolve { ex: { "<ligação>": [executivo GC Privado, analista judicial, faturão] }, arqs: [nomes lidos], motivo: "" } */
  async function ler(sel, op) {
    op = op || {};
    const ex = {}, arqs = [], erros = [];
    for (let i = 0; i < sel.length; i++) {
      const s = sel[i], nome = nomeArq(s.it.nome);
      try {
        const blob = op.lerArquivo ? await op.lerArquivo(s.it) : s.it.arquivo;
        if (!blob) throw new Error("não consegui abrir o arquivo");
        await lerUm(blob, s.tipo, op.aceita, ex, (l, t) => op.prog && op.prog("Lendo a Carteira Executiva...", Math.min(0.99, (i + l / (t || 1)) / sel.length)));
        arqs.push(nome);
      } catch (e) { erros.push('"' + nome + '": ' + (e && e.message || e)); }
    }
    return { ex, arqs, motivo: erros.join("; ") };
  }

  /* texto do responsável: "Isabella Celio" · "Jurídico: Rebeca Caroline" · "Faturão 99 - SECRETARIA…"; "" quando não tem */
  const txt = (x) => (x ? [x[0], x[1] && "Jurídico: " + x[1], x[2] && "Faturão " + x[2]].filter(Boolean).join(" · ") : "");
  // colunas do Excel, na ordem do cabeçalho COLUNAS
  const COLUNAS = ["Executivo de contas (GC Privado)", "Analista judicial", "Faturão (Pública)"];
  const celulas = (x) => (x ? [x[0] || "", x[1] || "", x[2] || ""] : ["", "", ""]);

  global.Carteira = { tipo, eh, identificar, ler, txt, celulas, COLUNAS };
})(typeof window !== "undefined" ? window : globalThis);
