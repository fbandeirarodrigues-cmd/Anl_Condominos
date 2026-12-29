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

  /* faturão abreviado para a tela: "99 - SECRETARIA DE EDUCAÇÃO SÃO GONÇALO" -> "99 · Sec. Educação SG" (mesma função do DRE_ARREC) */
  function abrevFaturao(s) {
    s = String(s || "").replace(/\s+/g, " ").trim(); if (!s) return "";
    const m = /^(\d+)\s*-\s*(.*)$/.exec(s), cod = m ? m[1] : "", r0 = m ? m[2] : s;
    const sa = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    // faturões estaduais (Bloco 1): sigla do órgão em vez do nome longo
    const EST = {SECRETARIADEESTADOEDUCACAOUENAOCOMPARTILHADA: "SEEDUC UE", DEGASE: "DEGASE", IMOVEISDASMERJUSADOSPELASEEDUCCOMPARTILHADA: "SEEDUC Imóveis SME", POLICIAMILITARDOESTADORJ: "PMERJ", POLICIACIVILDOESTADORJ: "PCERJ", SECRETARIAESTADUALDESAUDE: "SES", RIOPREVIDENCIA: "Rioprevidência", SECRETARIADEESTDEAGRICULEPECUARIA: "Sec. Est. Agricultura", SECRETARIADEESTADODECULTURA: "Sec. Est. Cultura", FUNARJ: "FUNARJ", SECDEESTADODEADMINISTPENITENCIARIA: "SEAP", FUNDACAOSANTACABRINI: "Fund. Santa Cabrini", TRIBUNALDEJUSTICADOESTADODORJ: "TJRJ", DERRJ: "DER-RJ", SECRETARIADEESTADODACASACIVIL: "Casa Civil", DETRANRJ: "DETRAN-RJ", SUBSECRETARIAMILITARDACASACIVIL: "Subsec. Militar Casa Civil", UERJADMCENTRAL2TESOURO: "UERJ Adm. 2", UENF: "UENF", FAETEC: "FAETEC", CEPERJ: "CEPERJ", SECRETARIADEESTADODETURISMO: "Sec. Est. Turismo", MINISTERIOPUBLICODORIODEJANEIRO: "MPRJ", FUNDACAOLEAOXIII: "Fund. Leão XIII", SECDEESTASSISTSOCIALEDIRHUMANOS: "Sec. Est. Assist. Social", FUNDACAOPARAAINFANCIAEADOLESCENCIA: "FIA", INEA: "INEA", DEFENSORIAPUBLICADORJ: "DPRJ", SUDERJ: "SUDERJ", CORPODEBOMBEIROSDORJ: "CBMERJ", EMOP: "EMOP", PESAGRORIO: "PESAGRO", EMATERRIO: "EMATER", RIOTRILHOS: "Riotrilhos", CEDAEPROPRIO: "CEDAE", SAUDECONTRATODEGESTAO: "SES Contr. Gestão", SECRETARIADEESTADOEDUCACAOUNIDADEADM: "SEEDUC Adm.", UERJADMCENTRAL1FIDC: "UERJ Adm. 1", FUNDACAOSAUDE: "Fund. Saúde RJ", CEASA: "CEASA", CEHAB: "CEHAB"};
    const est = EST[sa(r0).replace(/[^A-Z0-9]/g, "")];
    if (est) return (cod ? cod + " · " : "") + est;
    let r = " " + sa(r0).replace(/[.\-–]/g, " ").replace(/\s+/g, " ") + " ";
    const T = [
      [/ (DO )?(MUNICIPIO|CIDADE) (DE |DO )?RIO DE JANEIRO | RIO DE JANEIRO | (DO )?RJ /g, " RJ "], [/ (DE |DA )?SAO GONCALO | (DE )?SG /g, " SG "], [/ (DE )?MARICA /g, " MAR "], [/ (DE )?ITABORAI /g, " ITA "],
      [/ (DE )?TANGUA /g, " TAN "], [/ (DE )?SAQUAREMA /g, " SAQ "], [/ (DE )?NITEROI /g, " NIT "],
      [/ SECRETARIAS /g, " SECRETARIAS# "], [/ (SECRETARIA|SEC) (MUNICIPAL |MUN )?(DE |DA |DO |DOS |DAS )?/g, " SEC# "],
      [/ PREFEITURA (MUNICIPAL )?(DE )?| PREF (MUNICIPAL )?(DE )?/g, " PREF# "], [/ FUNDO MUNICIPAL (DE )?/g, " FUNDO# MUN# "],
      [/ MUNICIPIO (DE )?/g, " MUN# "], [/ AGRUPAMENTO /g, " AGRUP# "], [/ ASSI(STENCIA)? SOCIAL /g, " ASSIST# SOCIAL "],
      [/ DESENVOLVIMENTO /g, " DESENV# "], [/ ADMINISTRACAO /g, " ADM# "], [/ INSTITUTO /g, " INST# "], [/ COMPANHIA /g, " CIA# "],
      [/ CENTRO DE REFER(ENCIA)? /g, " CENTRO REF# "], [/ (DE|DA|DO|DOS|DAS|E) /g, " "],
    ];
    let a; do { a = r; T.forEach(([re, b]) => { r = r.replace(re, b); }); } while (a !== r);
    const SIG = new Set(["SG", "MAR", "ITA", "TAN", "SAQ", "RJ", "NIT", "CRE", "SEOP", "CODEMAR", "SEGOVI", "ACOSAL", "CEOM", "SA", "I", "II", "III", "IV"]);
    const AC = { SAUDE: "Saúde", EDUCACAO: "Educação", PUBLICA: "Pública", ESPORTE: "Esporte", SEGURANCA: "Segurança", CONSERVACAO: "Conservação", PROTECAO: "Proteção",
      BASICA: "Básica", COMUNICACAO: "Comunicação", HABITACAO: "Habitação", LICITACAO: "Licitação", ECONOMIA: "Economia", SOLIDARIA: "Solidária", PREVIDENCIA: "Previdência",
      SUSTENTAVEL: "Sustentável", CAMARA: "Câmara", SERVICOS: "Serviços", SERV: "Serv.", ESPEC: "Esp.", SOC: "Soc.", INTEGRIDADE: "Integridade", CEMITERIO: "Cemitério", FAMILIA: "Família", PROGR: "Progr.", SERVICO: "Serviço", ASSISTENCIA: "Assistência", ASSOCIACAO: "Assoc.", COMUNITARIA: "Comunitária", MUNICIPAL: "Mun." };
    const out = r.trim().split(" ").filter(Boolean).map((w) => {
      if (w.endsWith("#")) { const b = w.slice(0, -1); return b.charAt(0) + b.slice(1).toLowerCase() + (["SECRETARIAS", "FUNDO", "CENTRO"].includes(b) ? "" : "."); }
      if (SIG.has(w) || /\d/.test(w)) return w;
      if (AC[w]) return AC[w];
      return w.charAt(0) + w.slice(1).toLowerCase();
    }).join(" ");
    return (cod ? cod + " · " : "") + out;
  }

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
      if (!x[k]) { x[k] = t === "p" ? r : nomeProprio(r); if (t === "p") x[3] = abrevFaturao(r); }
    }, aoBytes);
    if (!col) throw new Error("não encontrei a coluna da matrícula");
  }

  /* Lê os arquivos escolhidos por identificar(). op: { lerArquivo(it) -> Blob, aceita(ligação) -> bool, prog(texto, fração) }.
     Devolve { ex: { "<ligação>": [executivo GC Privado, analista judicial, faturão, faturão abreviado] }, arqs: [nomes lidos], motivo: "" } */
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
  const txt = (x) => (x ? [x[0], x[1] && "Jurídico: " + x[1], x[2] && "Faturão " + (x[3] || x[2])].filter(Boolean).join(" · ") : "");
  // colunas do Excel, na ordem do cabeçalho COLUNAS
  const COLUNAS = ["Executivo de contas (GC Privado)", "Analista judicial", "Faturão (Pública)"];
  const celulas = (x) => (x ? [x[0] || "", x[1] || "", x[2] || ""] : ["", "", ""]);

  /* Item "Carteira Executiva" da barra de atualização (padrão DRE_ARREC). arqs: [{ nome, tipo: "g"|"j"|"p", mod: data em ms }].
     Atualização mensal: o mês vem do nome do arquivo ("GC Privado - Dez.26.xlsx"); sem mês no nome, da data em que foi salvo.
     Em dia = arquivos do mês corrente; 1 mês atrás = atenção; mais = desatualizada; faltando um dos 3 tipos = atenção. */
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], TIPOS = { g: "GC Privado", j: "Judicial", p: "Pública" };
  const ym = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  function mesArq(a) {
    const m = /(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*[\s._-]*(\d{2}(?:\d{2})?)(?!\d)/i.exec(nomeArq(a.nome).normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    if (m) return (m[2].length === 2 ? "20" + m[2] : m[2]) + "-" + String(MES.indexOf(m[1].toLowerCase()) + 1).padStart(2, "0");
    return a.mod ? ym(new Date(a.mod)) : "";
  }
  function itemAviso(arqs, hoje) {
    const dica = "\"GC Privado….xlsx\" (executivo de contas), \"Judicial….xlsx\" (analista) e \"Pública….xlsx\" (faturão), na pasta HOST_BASES\\Carteira Executiva\nAtualização mensal: troque pelos arquivos do mês (ex.: \"GC Privado - Jan.27.xlsx\"). Vale o mais recente de cada tipo.";
    const rec = {}; (arqs || []).forEach((a) => { if (a.tipo && (!rec[a.tipo] || (a.mod || 0) > (rec[a.tipo].mod || 0))) rec[a.tipo] = a; });
    const tem = Object.keys(TIPOS).filter((k) => rec[k]), faltam = Object.keys(TIPOS).filter((k) => !rec[k]).map((k) => TIPOS[k]);
    if (!tem.length) return { nome: "Carteira Executiva", freq: "mensal", estado: "falta", alerta: "não encontrada", texto: "", arq: [], dica };
    const mh = ym(hoje || new Date()), mais = tem.map((k) => mesArq(rec[k])).sort()[0] || "";
    const atras = mais ? (+mh.slice(0, 4) - +mais.slice(0, 4)) * 12 + (+mh.slice(5, 7) - +mais.slice(5, 7)) : 99;
    const ab = (m) => (m ? MES[+m.slice(5, 7) - 1] + "/" + m.slice(2, 4) : "mês desconhecido");
    const dia = (ms) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return { nome: "Carteira Executiva", freq: "mensal", estado: faltam.length ? "atencao" : atras <= 0 ? "ok" : atras === 1 ? "atencao" : "velha",
      alerta: [faltam.length ? "falta " + faltam.join(" e ") : "", atras >= 1 ? "falta " + ab(mh) : ""].filter(Boolean).join(" · "),
      texto: tem.map((k) => TIPOS[k] + " " + ab(mesArq(rec[k]))).join(" · "),
      arq: tem.map((k) => rec[k].nome + (rec[k].mod ? " (salvo em " + dia(rec[k].mod) + ")" : "")), dica };
  }
  // arquivos escolhidos por identificar(), no formato de itemAviso
  const resumoArqs = (sel) => (sel || []).map((s) => ({ nome: nomeArq(s.it.nome), tipo: s.tipo, mod: s.it.modificado ? +new Date(s.it.modificado) : 0 }));

  global.Carteira = { tipo, eh, identificar, ler, txt, celulas, COLUNAS, abrevFaturao, itemAviso, resumoArqs };
})(typeof window !== "undefined" ? window : globalThis);
