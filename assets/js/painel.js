/* painel.js — tela do painel de condomínios. Dados: Motor.montar (bases da pasta) + ajustes_condominios.json (avaliações).
   Nada de dados no código. Visões, recuperação e cadastro são recalculados na tela a cada filtro ou avaliação. */
(function () {
"use strict";
const VERSAO_PAINEL = "0.13.0";
const ESCOPO = "anl_condominos";
const AJ_PADRAO = "Registros JSON/ajustes_condominios.json";

const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat("pt-BR");
const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (v) => "R$\u00a0" + nf2.format(v || 0);
const mi = (v) => { const s = v < 0 ? "−" : ""; v = Math.abs(v || 0); return s + (v >= 1e6 ? "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mi" : v >= 1e3 ? "R$ " + Math.round(v / 1e3).toLocaleString("pt-BR") + " mil" : "R$ " + Math.round(v)); };
const pct = (a, b) => (b ? (a / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "0%");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const soma = (L, f) => L.reduce((a, x) => a + (f(x) || 0), 0);
const neg = (v, txt) => (v < 0 ? `<span class="neg">${txt}</span>` : txt);
const cardV = (q, v) => `<div class="v">${nf.format(q)}<span class="sep">|</span>${mi(v)}</div>`;
const TG = () => '<span class="tg" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg></span>';
const lsGet = (k) => { try { return localStorage.getItem(ESCOPO + ":" + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(ESCOPO + ":" + k, v); } catch (e) { /* sem armazenamento */ } };
function baixar(blob, nome) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

/* ---------------- estado ---------------- */
let R = null, P = null;                 // resultado do motor e período
let AJ = { versao: 1, lig: {} }, AJ_CAM = AJ_PADRAO, AJ_LOCAL = false, AJ_MIGRA = false; // avaliações
let PASTA_R = null;
const PROB = [["CONF", "Confirmados"], ["ALTA", "Alta"], ["MEDIA", "Média"], ["BAIXA", "Baixa"]];
const PROB_NOME = { CONF: "Confirmado", ALTA: "Alta", MEDIA: "Média", BAIXA: "Baixa", FORA: "Fora do critério", NAO: "Não é condomínio" };
const F = { prob: new Set((lsGet("prob") || "CONF,ALTA,MEDIA,BAIXA").split(",").filter(Boolean)), cid: "", cart: "" };
let QUEM = lsGet("quem") || "";
const MOT = (window.Classificacao && Classificacao.MOTIVOS) || {};
const MOT_CURTO = { forteCnpj: "Nome + CNPJ", forteSemCnpj: "Nome, sem CNPJ", cnpjFraco: "CNPJ + termo fraco", cnpjSo: "Só CNPJ", semTitular: "Titular não identificado",
  construtora: "Construtora/SPE", cnpjEmpresa: "CNPJ, nome de empresa", fraco: "Termo fraco", pf: "Sem indício no nome", empresa: "Empresa sem CNPJ" };

const aval = (x) => AJ.lig[x.l] || null;
function probEf(x) {
  const a = aval(x);
  if (a && a.s === "sim") return "CONF";
  if (a && a.s === "nao") return "NAO";
  return x.p ? (x.p === "MÉDIA" ? "MEDIA" : x.p) : "FORA";
}
const ppTag = (x) => { const p = probEf(x); return `<span class="pp ${p === "NAO" ? "BAIXA" : p}" title="${esc(PROB_NOME[p])}${x.mo ? " · " + esc(MOT[x.mo] || "") : x.fo ? " · " + esc(x.fo) : ""}">${esc(PROB_NOME[p])}</span>`; };
const noUniverso = (x) => { const p = probEf(x); return p !== "NAO" && p !== "FORA"; };
const passaLocal = (x) => (!F.cid || x.ci === F.cid) && (!F.cart || x.mc === F.cart);
const filtrado = () => R.L.filter((x) => noUniverso(x) && F.prob.has(probEf(x)) && passaLocal(x));

/* ---------------- visões do radar ---------------- */
function visoes() {
  const n = P.meses.length, A = P.abrev, N = P.nomes;
  if (n === 3) return [
    { id: "F", nome: "Sem pagamento nos 3 meses", pat: [0, 0, 0], cls: "prio", tag: "MAIOR DÉBITO", desc: "Nenhum pagamento em " + A.join(", ") + ", com débito vencido", ex: "sem débito vencido" },
    { id: "A", nome: "Parou de pagar", pat: [1, 0, 0], cls: "prio", tag: "PRIORIDADE", desc: "Sem pagamento há 2 meses, com débito vencido", ex: "sem débito vencido" },
    { id: "B", nome: "Pulou " + N[1], pat: [1, 0, 1], desc: "Voltou a pagar em " + A[2] + ", mas ainda tem débito vencido", ex: "quitaram tudo em " + A[2] },
    { id: "C", nome: "Parou em " + N[2], pat: [1, 1, 0], mt: 2, cls: "alerta", desc: "Fatura de " + A[2] + " vencida e não paga", ex: "sem fatura de " + A[2] + " vencida (em dia)" },
    { id: "D", nome: "Pagou só " + N[1], pat: [0, 1, 0], mt: 2, desc: "Não pagou " + A[0] + "; fatura de " + A[2] + " vencida e não paga", ex: "sem fatura de " + A[2] + " vencida (em dia)" },
    { id: "G", nome: "Voltou a pagar", pat: [0, null, 1], cls: "ok", desc: "Não pagou em " + A[0] + ", pagou em " + A[2] + ", mas ainda tem débito", ex: "sem débito vencido" },
    { id: "E", nome: "Pagou os 3 meses", pat: [1, 1, 1], desc: "Paga todo mês, mas acumula débito vencido", ex: "sem débito vencido (em dia)" },
  ];
  if (n === 2) return [
    { id: "C", nome: "Parou em " + N[1], pat: [1, 0], mt: 1, cls: "alerta", desc: "Fatura de " + A[1] + " vencida e não paga", ex: "em dia" },
    { id: "E", nome: "Pagou os 2 meses", pat: [1, 1], desc: "Paga todo mês, mas acumula débito vencido", ex: "em dia" },
    { id: "F", nome: "Sem pagamento nos 2 meses", pat: [0, 0], cls: "prio", tag: "MAIOR DÉBITO", desc: "Nenhum pagamento, com débito vencido", ex: "sem débito vencido" },
    { id: "G", nome: "Voltou a pagar", pat: [0, 1], cls: "ok", desc: "Pagou em " + A[1] + ", mas ainda tem débito", ex: "sem débito vencido" },
  ];
  if (n === 1) return [
    { id: "E", nome: "Pagou em " + N[0], pat: [1], desc: "Pagou no mês, mas tem débito vencido", ex: "em dia" },
    { id: "F", nome: "Não pagou em " + N[0], pat: [0], cls: "prio", desc: "Sem pagamento no mês, com débito vencido", ex: "sem débito vencido" },
  ];
  return [];
}
const pagou = (x, i) => !!(x.pm & (1 << i));
const casa = (v, x) => v.pat.every((b, i) => b === null || !!b === pagou(x, i));
function refDoMes(ym) { const r = ym.slice(5) + "/" + ym.slice(2, 4); return P.refs.indexOf(r); }

let V = [], RS = [];
function calcRadar(U) {
  V = visoes();
  const st = V.map((v) => ({ v, L: [], exN: 0 }));
  for (const x of U) {
    const i = V.findIndex((v) => casa(v, x)); if (i < 0) continue;
    const v = V[i];
    let entra = x.dv > 0;
    if (entra && v.mt != null) { const j = refDoMes(P.meses[v.mt]); if (j >= 0) entra = x.fr[j][3] === 0; }
    if (entra) st[i].L.push(x); else st[i].exN++;
  }
  st.forEach((s) => s.L.sort((a, b) => b.dv - a.dv));
  return st;
}

/* ---------------- radar: desenho ---------------- */
const ab = (m) => Motor.AB[+m.slice(5) - 1];
const chips = (pat) => `<span class="pats">${pat.map((b, k) => b === null ? `<span class="pmz on" style="background:var(--c1);color:var(--c3)" title="Pagou ou não em ${ab(P.meses[k])}">${ab(P.meses[k])}</span>` : `<span class="pmz${b ? " on" : ""}" title="${b ? "Pagou" : "Não pagou"} em ${ab(P.meses[k])}">${ab(P.meses[k])}</span>`).join("")}</span>`;
const chipsX = (x) => `<span class="pats">${P.meses.map((m, k) => `<span class="pmz${pagou(x, k) ? " on" : ""}" title="${pagou(x, k) ? "Pagou" : "Não pagou"} em ${ab(m)}">${ab(m)}</span>`).join("")}</span>`;
const porCidade = (L) => { const m = {}; L.forEach((x) => { const c = x.ci || "—"; (m[c] = m[c] || [0, 0])[0]++; m[c][1] += x.dv; }); return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0])).map(([c, v]) => `${esc(cap(c))} <b>${nf.format(v[0])}</b> · ${mi(v[1])}`).join(" &nbsp;|&nbsp; "); };
const CIDADES = { "SAO GONCALO": "São Gonçalo", "MARICA": "Maricá", "ITABORAI": "Itaboraí", "TANGUA": "Tanguá", "SAQUAREMA": "Saquarema", "NITEROI": "Niterói" };
const cap = (s) => { const u = String(s || "").trim().toUpperCase(); if (CIDADES[u]) return CIDADES[u];
  return u.toLowerCase().replace(/(^|\s|-|\/)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Do|Da|Dos|Das|E)\b/g, (w) => w.toLowerCase()); };

function drawRadarTudo(U) {
  const temArr = P.meses.length > 0;
  document.querySelector('#abas [data-aba=radar]').hidden = !temArr;
  if (!temArr) return;
  RS = calcRadar(U);
  const dvTot = soma(U, (x) => x.dv);
  $("tBarW").innerHTML = barraTrat();
  $("rnote").innerHTML = "Arrecadação de <b>" + P.abrev.join(", ") + "</b>" + (P.corte ? " (pagamentos até " + esc(P.corte) + ")" : "") +
    (P.refs.length ? " · faturas <b>" + P.refs.join(" e ") + "</b>" : "") + (P.temSdc && P.sdcData ? " · Saldo de contas de <b>" + esc(P.sdcData.slice(0, 5)) + "</b>" : "") + " · quem quitou tudo sai do radar.";
  let si = RS.findIndex((s) => s.v.id === RSEL); if (si < 0) { si = 0; RSEL = RS[0].v.id; }
  $("rcards").innerHTML = RS.map((s, i) => `<button type="button" class="rc ${s.v.cls || ""}${i === si ? " sel" : ""}" data-rv="${i}" aria-pressed="${i === si}" title="Mostrar esta visão na lista abaixo"><div class="l">${i + 1}. ${esc(s.v.nome)}${chips(s.v.pat)}</div>${cardV(s.L.length, soma(s.L, (x) => x.dv))}<div class="s">${pct(soma(s.L, (x) => x.dv), dvTot)} do débito vencido · ${nf.format(soma(s.L, (x) => x.eco))} economias</div><div class="d">${esc(s.v.desc)}</div></button>`).join("");
  // uma só lista, fixa, com a visão do card selecionado
  $("rviews").innerHTML = [RS[si]].map((s) => {
    const i = si, v = s.v, cids = [...new Set(s.L.map((x) => x.ci))].sort();
    const old = RS_UI[v.id] || (RS_UI[v.id] = { q: "", cid: "", top: 10, open: false });
    return `<div class="card full accs fixa" id="rv${i}"><div class="sum"><div class="sh"><h2 class="vh">${i + 1}. ${esc(v.nome)}${v.tag ? `<span class="tag pr">${v.tag}</span>` : ""}${chips(v.pat)}</h2>
<div class="ss">${nf.format(s.L.length)} condomínios · <b class="dvv">${mi(soma(s.L, (x) => x.dv))}</b> de débito vencido · ${nf.format(soma(s.L, (x) => x.eco))} economias · ${nf.format(s.L.filter((x) => x.dv >= 5000).length)} acima de R$ 5 mil${atrasadas(s)}${s.exN ? ` · <span title="Têm esse padrão de pagamento, mas não entram na lista">${nf.format(s.exN)} ${esc(v.ex)}</span>` : ""}</div>
<div class="rz">${porCidade(s.L) || "—"}</div></div><div class="acts"><button type="button" class="xbtn" data-rx="${i}">Exportar em Excel</button></div></div>
<div class="tools"><input type="search" data-rq="${i}" value="${esc(old.q)}" placeholder="Buscar condomínio, ligação, bairro ou executivo" aria-label="Buscar condomínio, ligação, bairro ou executivo"><select data-rcid="${i}" aria-label="Cidade"><option value="">Todas as cidades</option>${cids.map((c) => `<option${c === old.cid ? " selected" : ""} value="${esc(c)}">${esc(cap(c))}</option>`).join("")}</select><button type="button" class="xbtn ghost" data-rtop="${i}" title="Abre um popup com os ${TOP_POP} maiores débitos desta visão (com a busca e a cidade escolhidas)">Ver top ${TOP_POP}</button></div>
<div class="tw"><table><thead><tr><th>#</th><th>Condomínio</th><th>Ligação</th><th>Cidade</th><th class="num">Econ.</th><th>Pagou</th>${P.refs.map((r) => `<th class="num">Fatura ${esc(r)}</th>`).join("")}<th class="num">Saldo de contas</th><th class="num">Débito vencido</th><th>Tratativa</th></tr></thead><tbody id="rvb${i}"></tbody></table></div>
<div class="more"><span id="rvc${i}"></span></div><div class="msg" id="rvm${i}" role="status"></div></div>`;
  }).join("");
  drawView(si);
}
// conferência das referências puladas: quem voltou a pagar pagou referências antigas? (colunas Mês e Ano da arrecadação)
function atrasadas(s) {
  const n = P.meses.length, v = s.v; if (!n || v.pat[n - 1] !== 1) return "";
  const A = P.abrev[n - 1], com = s.L.filter((x) => x.rp > 0), out = [];
  out.push(`<span title="Pagamentos em ${esc(A)} de referências anteriores a ${esc(A)} (colunas Mês e Ano do Acomp. de Arrecadação)">${nf.format(com.length)} pagaram referências atrasadas em ${esc(A)} (${mi(soma(com, (x) => x.rp))})</span>`);
  v.pat.forEach((b, k) => { if (b !== 0 || k === n - 1) return; const j = refDoMes(P.meses[k]); if (j < 0) return;
    const q = s.L.filter((x) => (x.fr[j][4] || []).some((p) => p[0] > P.meses[k])).length;
    out.push(`<span title="Fatura da referência ${esc(P.refs[j])} paga depois de ${esc(P.nomes[k])}">${nf.format(q)} pagaram a fatura ${esc(P.refs[j])} depois</span>`); });
  return " · " + out.join(" · ");
}
const RS_UI = {};
let RSEL = lsGet("rsel") || "";
const RST = ["vencida", "vence hoje", "a vencer", "quitada", "zerada", "sem fatura"];
function listaView(i) {
  const s = RS[i], u = RS_UI[s.v.id], q = u.q.toLowerCase();
  return s.L.filter((x) => (!u.cid || x.ci === u.cid) && (!q || buscaTxt(x).includes(q)));
}
/* débito vencido: valor em vermelho com ⚠ quando maior que zero */
function dvTxt(v) { return v > 0 ? `<b class="dvv" title="Débito vencido">⚠ ${brl(v)}</b>` : "—"; }
function fcel(f) {
  if (f[0] === null) return '<td class="num" style="color:var(--muted)">—<small>sem fatura</small></td>';
  const pe = f[4] || [], pg = pe.length ? `<small class="pe" title="${esc(pe.map((p) => ab(p[0]) + ": " + brl(p[1])).join("\n"))}">${f[3] === 3 ? "paga" : "pagou parte"} em ${pe.map((p) => ab(p[0])).join(" e ")}</small>` : "";
  return `<td class="num${f[3] === 0 ? " ven" : ""}">${brl(f[0])}<small>${f[3] === 0 ? "⚠ vencida · aberto " + brl(f[2]) : RST[f[3]]}${f[1] ? " · " + f[1].slice(8, 10) + "/" + f[1].slice(5, 7) : ""}</small>${pg}</td>`;
}
/* Carteira Executiva: responsável do condomínio (x.ex = [executivo GC Privado, analista judicial, faturão]); sem responsável = em branco */
// na tela o faturão vai abreviado (ex[3]: "99 · Sec. Educação SG"); o nome completo fica na dica, na busca e no Excel
const exT = (x, longo) => (x.ex ? [x.ex[0], x.ex[1] && "Jurídico: " + x.ex[1], x.ex[2] && "Faturão " + (longo ? x.ex[2] : x.ex[3] || x.ex[2])].filter(Boolean).join(" · ") : "");
const exH = (x) => { const s = exT(x); return s ? ` · <span class="exe" title="${esc("Responsável na Carteira Executiva: " + exT(x, 1))}">👤 ${esc(s)}</span>` : ""; };
const exC = (x) => { const e = x.ex || []; return [e[0] || "", e[1] || "", e[2] || ""]; };
const buscaTxt = (x) => (x.c + " " + x.l + " " + x.ba + " " + exT(x) + " " + exT(x, 1)).toLowerCase();
const nomeCel = (x) => `<td class="cli"><button type="button" class="lk" data-ficha="${esc(x.l)}">${esc(x.c || "(sem nome)")}</button>${ppTag(x)}${x.tt ? '<span class="tag w" title="O nome no pagamento é diferente do cadastro">TROCA DE TITULAR?</span>' : ""}<small>${esc(cap(x.ba))}${x.mo ? " · " + esc(MOT_CURTO[x.mo] || "") : ""}${exH(x)}</small></td>`;
/* colunas da lista do radar (a mesma estrutura na tela e no popup dos 50 maiores) */
function colsRadar() {
  return [["#", (x, j) => `<td class="num" style="color:var(--muted)">${j + 1}</td>`], ["Condomínio", nomeCel], ["Ligação", (x) => `<td class="lg">${esc(x.l)}</td>`], ["Cidade", (x) => `<td>${esc(cap(x.ci))}</td>`],
    ["Econ.", (x) => `<td class="num">${nf.format(x.eco)}</td>`, 1], ["Pagou", (x) => `<td class="pg">${chipsX(x)}</td>`]]
    .concat(P.refs.map((r, k) => ["Fatura " + esc(r), (x) => fcel(x.fr[k]), 1]))
    .concat([["Saldo de contas", (x) => `<td class="num">${P.temSdc ? brl(x.sd) + (x.nc ? `<small>${x.nc} conta${x.nc > 1 ? "s" : ""}</small>` : "") : "—"}</td>`, 1],
      ["Débito vencido", (x) => `<td class="num">${dvTxt(x.dv)}</td>`, 1], ["Tratativa", celTrat]]);
}
const TOP_POP = 50;
function abreTop(i) {
  const s = RS[i], u = RS_UI[s.v.id], L = listaView(i), T = L.slice(0, TOP_POP);
  abreLista({ L: T, top: TOP_POP, cols: colsRadar(), titulo: `${i + 1}. ${s.v.nome} · ${T.length < L.length ? "os " + TOP_POP + " maiores débitos" : "lista completa"}`,
    nota: `${nf.format(T.length)} de ${nf.format(L.length)} condomínios${u.cid ? " em " + cap(u.cid) : ""}${u.q ? ' com "' + u.q + '"' : ""} · ${brl(soma(T, (x) => x.dv))} de débito vencido, do maior para o menor.`,
    xlTxt: "Baixar estes " + nf.format(T.length) + " (Excel)",
    arq: "condominios_radar_top" + TOP_POP + "_" + slug(s.v.nome) + (u.cid ? "_" + slug(u.cid) : "") + ".xlsx", aba: "Top " + TOP_POP,
    extra: { h: ["Ranking (débito)", "Visão"], f: (x, j) => [j + 1, s.v.nome] } });
}
function drawView(i) {
  const L = listaView(i), u = RS_UI[RS[i].v.id], n = Math.min(u.top, L.length);
  $("rvb" + i).innerHTML = L.slice(0, n).map((x, j) => "<tr>" + colsRadar().map((c) => c[1](x, j)).join("") + "</tr>").join("")
    || `<tr><td colspan="${9 + P.refs.length}" style="padding:24px;text-align:center;color:var(--muted)">Nenhum condomínio encontrado.</td></tr>`;
  $("rvc" + i).textContent = L.length ? `${n} de ${nf.format(L.length)} condomínios, do maior débito vencido para o menor. "Ver top ${TOP_POP}" abre os ${TOP_POP} maiores; o Excel traz a lista completa.` : "";
  document.querySelector(`[data-rtop="${i}"]`).disabled = !L.length;
}

const destino = (cam) => (PASTA_R ? PASTA_R.pasta + "\\" : "") + String(cam).replace(/\//g, "\\");

/* ---------------- tratativas (compartilhadas com o One Page do DRE_ARREC) ----------------
   Arquivo HOST_BASES/Registros JSON/tratativas_clientes.json, o mesmo do One Page (o antigo, solto na raiz, é lido e juntado): o que for registrado lá aparece aqui e vice-versa.
   Formato do One Page, sem nada a mais no topo: { "<ligação>": { nome, diretoria, hist: [{ em, plano, txt, deb, por }] } }.
   A gravação usa a mesma trava do One Page (Web Locks, mesmo site) e lê o arquivo na hora de gravar.
   Status do mês atual da janela: Pendente = sem tratativa no mês; Em andamento = com tratativa no mês e débito vencido;
   Recuperado = com tratativa no mês e sem débito vencido. */
const TR_PADRAO = "Registros JSON/tratativas_clientes.json", TR_ANTIGO = "tratativas_clientes.json";
const TR_TRAVA = "dre_arrec::json:tratativas_clientes.json"; // mesma trava do One Page
const PLANOS = ["Contato", "Visita", "Corte", "Acordo", "Previsão"];
let TR = {}, TR_CAM = TR_PADRAO, TR_LOCAL = false, TR_OLD = null, TRAT_X = null;
const ehLig = (k) => /^\d+$/.test(k);
// junta tratativas (sem repetir o mesmo registro, pela data e hora)
function juntaTrat(d, de) {
  for (const [l, o] of Object.entries(de || {})) {
    if (!ehLig(l) || !o || !o.hist) continue;
    const alvo = d[l] || (d[l] = { nome: o.nome || "", diretoria: o.diretoria || "LESTE", hist: [] });
    const tem = new Set((alvo.hist || (alvo.hist = [])).map((r) => r.em));
    o.hist.forEach((r) => { if (!tem.has(r.em)) alvo.hist.push(r); });
    alvo.hist.sort((a, b) => String(a.em).localeCompare(String(b.em)));
  }
  return d;
}
const mesLocal = (iso) => { const d = new Date(iso); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const mesTrat = () => (P && P.meses.length ? P.meses[P.meses.length - 1] : isoLocal(new Date()).slice(0, 7));
const histTrat = (l) => (TR[l] && TR[l].hist) || [];
const histMes = (l) => histTrat(l).filter((r) => mesLocal(r.em) === mesTrat());
const regPlanoMes = (l) => { const h = histMes(l); for (let i = h.length - 1; i >= 0; i--) if (h[i].plano) return h[i]; return null; };
const planoMes = (l) => { const r = regPlanoMes(l); return r ? r.plano : ""; };
// "Previsão" guarda a data prevista de pagamento coletada (prev = "AAAA-MM-DD"), igual ao One Page do DRE_ARREC
const dPrev = (iso, ano) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + (ano ? "/" + iso.slice(0, 4) : "") : "");
const prevMes = (l) => { const r = regPlanoMes(l); return r && r.plano === "Previsão" && r.prev ? r.prev : ""; };
function statusTrat(x) { return !histMes(x.l).length ? "pend" : x.dv > 0 ? "and" : "rec"; }
const ST_NOME = { pend: "Pendente", and: "Em andamento", rec: "Recuperado" };
const dataHora = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
function chipTrat(x) {
  const s = statusTrat(x), h = histTrat(x.l), hm = histMes(x.l), pl = s !== "pend" ? planoMes(x.l) : "", pv = s === "and" ? prevMes(x.l) : "";
  const dica = (!h.length ? "Nenhuma tratativa registrada" : hm.length + " tratativa" + (hm.length === 1 ? "" : "s") + " em " + ab(mesTrat()) + " · " + h.length + " no histórico") + " · clique para ver ou registrar";
  // Previsão com data: "Previsão | 30/12" no lugar de "Em andamento"
  return `<button type="button" class="trat ${s}" data-trat="${esc(x.l)}" title="${esc(dica + (pv ? " · pagamento previsto em " + dPrev(pv, true) : ""))}">${pl ? `<b>${esc(pl)}</b><i></i>` : ""}${pv ? dPrev(pv) : ST_NOME[s]}</button>`;
}
const celTrat = (x) => `<td class="tc">${chipTrat(x)}</td>`;
function celulasTrat(x) {
  const h = histTrat(x.l); if (!h.length) return ["Pendente", "", "", ""];
  const nv = h.slice().reverse(), s = statusTrat(x);
  return [ST_NOME[s], s !== "pend" ? planoMes(x.l) + (prevMes(x.l) ? " " + dPrev(prevMes(x.l), true) : "") : "", dataHora(nv[0].em), nv.map((r) => dataHora(r.em) + " – " + (r.plano ? "[" + r.plano + (r.prev ? " " + dPrev(r.prev, true) : "") + "] " : "") + r.txt + (r.por ? " (" + r.por + ")" : "")).join("\n")];
}
async function lerTratativas(r) {
  TR_LOCAL = r.gravavel === false; TR = {}; TR_CAM = TR_PADRAO; TR_OLD = null;
  const ler = async (re) => { const it = r.arquivos.find((a) => re.test(String(a.nome).replace(/\\/g, "/"))); if (!it) return null;
    const tx = new TextDecoder("utf-8").decode(await pasta.lerConteudo(it)); return tx.trim() ? JSON.parse(tx) : {}; };
  // arquivo na pasta "Registros JSON"; o antigo, solto na raiz, é juntado (sem repetir) e levado para lá na próxima gravação
  try { TR = (await ler(/^registros json\/tratativas_clientes\.json$/i)) || {}; }
  catch (e) { TR = {}; aviso('Não consegui ler "' + TR_PADRAO + '": as tratativas não aparecem. ' + (e.message || e), true); }
  try { const raizAnt = await ler(/^tratativas_clientes\.json$/i); if (raizAnt && Object.keys(raizAnt).length) { TR_OLD = juntaTrat(TR_OLD || {}, raizAnt); juntaTrat(TR, raizAnt); } }
  catch (e) { /* arquivo antigo ilegível: ignora */ }
  try { const old = await ler(/(^|\/)tratativas_condominios\.json$/i); if (old && old.lig && Object.keys(old.lig).length) { TR_OLD = juntaTrat(TR_OLD || {}, old.lig); juntaTrat(TR, old.lig); } } catch (e) { /* arquivo antigo ilegível: ignora */ }
  if (TR_LOCAL) { try { const loc = JSON.parse(lsGet("tratativas") || "null"); if (loc) juntaTrat(TR, loc.lig || loc); } catch (e) { /* nada */ } }
}
// relê o arquivo compartilhado (para mostrar o que foi registrado no One Page depois que a página abriu)
async function relerTrat() {
  if (TR_LOCAL || !pasta || !pasta.lerJson) return false;
  try { let d = await pasta.lerJson(TR_PADRAO); if (!d && !TR_OLD) return false; d = d || {}; if (TR_OLD) juntaTrat(d, TR_OLD); const mudou = JSON.stringify(d) !== JSON.stringify(TR); TR = d; return mudou; }
  catch (e) { return false; } // inválido no meio da sincronização: fica o que já estava
}
function abreTrat(l, msg) {
  const x = R.L.find((y) => y.l === l); if (!x) return; TRAT_X = x;
  const h = histTrat(l).slice().reverse(), ven = x.fr.filter((f) => f[3] === 0).map((f) => f[1].slice(8, 10) + "/" + f[1].slice(5, 7));
  $("tratH").textContent = x.c || "(sem nome)";
  $("tratN").innerHTML = `Ligação <b>${esc(x.l)}</b> · ${esc(cap(x.ci))} · ${nf.format(x.eco)} economias · débito vencido ${dvTxt(x.dv)}${ven.length ? " · venc. " + ven.join(" e ") : ""} &nbsp;${chipTrat(x).replace("<button", '<span').replace("</button>", "</span>")}`;
  $("tratB").innerHTML = `<div class="planos" role="radiogroup" aria-label="Plano de ação"><span>Plano de ação</span>${PLANOS.map((p) => `<button type="button" class="plano" data-plano="${p}" role="radio" aria-checked="false">${p}</button>`).join("")}</div>
<div class="tprev" id="tPrevBox" hidden><label for="tPrev">Data prevista de pagamento</label><input type="date" id="tPrev" min="${isoLocal(new Date())}"></div>
<label for="tTxt">Nova tratativa</label><textarea id="tTxt" rows="3" placeholder="Ex.: falei com o síndico, prometeu pagar a fatura de novembro até 20/12."></textarea>
<div class="g2"><div><label for="tQuem">Seu nome</label><input id="tQuem" value="${esc(QUEM)}"></div><div style="display:flex;align-items:flex-end;gap:10px"><button type="button" class="btn" id="tSalva">Salvar tratativa</button><span class="msg${msg && msg.erro ? " erro" : ""}" id="tMsg" role="status">${msg ? esc(msg.txt) : ""}</span></div></div>
<h3>Histórico (todos os meses)</h3><p class="nota">O status de ${esc(ab(mesTrat()))}/${esc(mesTrat().slice(2, 4))} (mês atual da janela) considera só as tratativas registradas nesse mês, marcadas em laranja.</p>
${h.length ? `<ol class="th">${h.map((r) => `<li class="${mesLocal(r.em) === mesTrat() ? "mes" : ""}"><time>${dataHora(r.em)}</time>${r.plano ? `<span class="pl">${esc(r.plano)}${r.prev ? " · pagamento em " + dPrev(r.prev, true) : ""}</span>` : ""}${r.por ? `<em>${esc(r.por)}</em>` : ""}${r.deb != null ? `<em>débito na hora: ${brl(r.deb)}</em>` : ""}<p>${esc(r.txt)}</p></li>`).join("")}</ol>` : '<p class="nota">Nenhuma tratativa registrada ainda.</p>'}
<p class="nota">As tratativas ficam em <code>${esc(TR_LOCAL ? "este navegador (modo alternativo)" : destino(TR_CAM))}</code>${TR_LOCAL ? "" : ", o mesmo arquivo do One Page do DRE_ARREC: o que for registrado lá aparece aqui e vice-versa"}.</p>`;
  const d = $("dlgTrat"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
  if (!msg) relerTrat().then((m) => { if (m && TRAT_X === x && d.open) { redesenha(); abreTrat(l, { txt: "Atualizado com as tratativas mais recentes do arquivo." }); } });
}
async function salvarTrat() {
  const x = TRAT_X, txt = $("tTxt").value.trim(), sel = document.querySelector("#tratB .plano[aria-checked=true]"), plano = sel ? sel.dataset.plano : "";
  const prev = plano === "Previsão" ? $("tPrev").value : "";
  const falta = !plano ? "Escolha o plano de ação antes de salvar." : plano === "Previsão" && !/^\d{4}-\d\d-\d\d$/.test(prev) ? "Preencha a data prevista de pagamento." : !txt ? "Escreva a tratativa antes de salvar." : "";
  if (falta) { $("tMsg").textContent = falta; $("tMsg").classList.add("erro"); return; }
  QUEM = $("tQuem").value.trim(); lsSet("quem", QUEM);
  const reg = { em: new Date().toISOString(), plano, txt, deb: Math.round((x.dv || 0) * 100) / 100, por: QUEM };
  if (prev) reg.prev = prev;
  const aplica = (d) => { if (TR_OLD) juntaTrat(d, TR_OLD); const k = String(x.l); d[k] = d[k] || { nome: x.c, diretoria: "LESTE", hist: [] }; (d[k].hist || (d[k].hist = [])).push(reg); return d; };
  $("tSalva").disabled = true; $("tMsg").textContent = "Gravando..."; $("tMsg").classList.remove("erro");
  try {
    if (!TR_LOCAL && pasta) { TR = await pasta.atualizarJson(TR_CAM, aplica, { trava: TR_TRAVA }); TR_OLD = null; }
    else { TR = aplica(TR); lsSet("tratativas", JSON.stringify(TR)); }
    redesenha(); if (DLG && $("dlgLista").open) drawLista();
    abreTrat(x.l, { txt: TR_LOCAL ? "Tratativa salva neste navegador (modo alternativo)." : "Tratativa salva em " + destino(TR_CAM) + "." });
  } catch (e) { console.error(e); abreTrat(x.l, { txt: "Não gravou: " + (e && e.message || e), erro: true }); }
}
// radar das tratativas: barra cinza/laranja/verde e popup com as 3 abas
function radarTrat() {
  const U = filtrado(), ord = U.filter((x) => x.dv > 0).sort((a, b) => b.dv - a.dv);
  const pend = ord.slice(0, 30).filter((x) => statusTrat(x) === "pend");
  const and = U.filter((x) => statusTrat(x) === "and").sort((a, b) => b.dv - a.dv);
  const rec = U.filter((x) => statusTrat(x) === "rec").sort((a, b) => (debTr(b) || 0) - (debTr(a) || 0));
  return { pend, and, rec };
}
const debTr = (x) => { const h = histMes(x.l).find((r) => r.deb != null); return h ? h.deb : null; };
function barraTrat() {
  const r = radarTrat(), T = r.pend.length + r.and.length + r.rec.length || 1, seg = [["pend", r.pend.length, "pendentes"], ["and", r.and.length, "em andamento"], ["rec", r.rec.length, "recuperados"]];
  return `<button type="button" class="tbar" id="tBar" title="Radar das tratativas de ${esc(ab(mesTrat()))}: clique para ver as listas">
<span class="tb-l">${seg.map(([k, n]) => `<span style="flex:${n} 0 0" class="${k}"></span>`).join("")}</span>
<span class="tb-t">${seg.map(([k, n, s]) => `<b class="${k}">● ${nf.format(n)} ${s}</b>`).join("")}<small>tratativas de ${esc(ab(mesTrat()))}/${esc(mesTrat().slice(2, 4))} · pendentes = top 30 por débito sem tratativa no mês</small></span></button>`;
}
function abreRadarTrat(k) {
  const r = radarTrat(), A = { rec: ["Recuperados", r.rec], and: ["Em andamento", r.and], pend: ["Pendentes", r.pend] }, L = A[k][1], m = ab(mesTrat());
  const cols = [["#", (x, j) => `<td class="num" style="color:var(--muted)">${j + 1}</td>`], ["Condomínio", nomeCel], ["Ligação", (x) => `<td class="lg">${esc(x.l)}</td>`], ["Cidade", (x) => `<td>${esc(cap(x.ci))}</td>`],
    ["Pagou", (x) => `<td class="pg">${chipsX(x)}</td>`]]
    .concat(k === "rec" ? [["Débito na tratativa", (x) => `<td class="num">${debTr(x) != null ? brl(debTr(x)) : "—"}</td>`, 1]] : [])
    .concat([["Débito vencido hoje", (x) => `<td class="num">${dvTxt(x.dv)}</td>`, 1], ["Última tratativa", (x) => { const h = histTrat(x.l); return `<td>${h.length ? dataHora(h[h.length - 1].em) : "—"}</td>`; }], ["Tratativa", celTrat]]);
  abreLista({ L, cols, titulo: "Tratativas de " + m + " · " + A[k][0],
    nota: { rec: `Condomínios com tratativa em ${m} que já não têm débito vencido.`, and: `Condomínios com tratativa em ${m} que ainda têm débito vencido.`, pend: `Condomínios do top 30 por débito vencido (com os filtros da tela) sem tratativa registrada em ${m}.` }[k],
    chips: ["rec", "and", "pend"].map((c) => `<button type="button" class="chip" data-trg="${c}" aria-pressed="${c === k}">${A[c][0]} <em>${nf.format(A[c][1].length)}</em></button>`).join(""),
    arq: "tratativas_condominios_" + mesTrat() + "_" + slug(A[k][0]) + ".xlsx", aba: A[k][0], extra: { h: ["Ranking", "Status"], f: (x, j) => [j + 1, A[k][0]] } });
}

/* ---------------- exportação ---------------- */
function linhaBase(x) {
  const a = aval(x);
  return [Number(x.l) || x.l, x.c, PROB_NOME[probEf(x)], MOT[x.mo] || x.fo || "", x.cat, x.sub, x.ut, x.eco, x.doc, x.mc, x.cu, cap(x.ci), cap(x.ba), x.en || "", x.fm || null, x.am || null,
    a ? ({ sim: "É condomínio", nao: "Não é", duvida: "Em dúvida" }[a.s] || "") : "", a ? a.obs || "" : ""].concat(celulasTrat(x), exC(x));
}
const CAB_BASE = ["Ligação", "Nome", "Probabilidade", "Motivo", "Categoria", "Subcategoria", "Utilização", "Economias", "Documento", "Carteira", "Curva", "Cidade", "Bairro", "Endereço", "Média faturamento (R$)", "Média arrecadação (R$)", "Avaliação", "Observação", "Status da tratativa", "Plano de ação", "Data da última tratativa", "Tratativas (mais nova primeiro)", "Executivo de contas (GC Privado)", "Analista judicial", "Faturão (Pública)"];
function cabPag() {
  const h = P.meses.map((m) => "Pagou em " + ab(m));
  P.meses.forEach((m) => h.push("Valor pago em " + ab(m) + " (R$)"));
  P.refs.forEach((r) => h.push("Fatura " + r + " (R$)", "Em aberto " + r + " (R$)", "Vencimento " + r, "Situação " + r, "Pago em (ref. " + r + ")"));
  return h.concat(["Saldo de contas (R$)", "Contas vencidas (qtd)", "Débito vencido (R$)", "Pendências pagas em " + (P.abrev[P.abrev.length - 1] || "") + " (R$)"]);
}
function linhaPag(x) {
  const r = P.meses.map((_, k) => (pagou(x, k) ? "Sim" : "Não"));
  P.meses.forEach((_, k) => r.push(x.vm[k] || null));
  x.fr.forEach((f) => r.push(f[0], f[0] === null ? null : f[2], f[1] ? new Date(f[1] + "T12:00:00") : null, RST[f[3]], (f[4] || []).map((p) => ab(p[0]) + " " + nf2.format(p[1])).join("; ")));
  return r.concat([P.temSdc ? x.sd : null, x.nc || null, x.dv, x.rp || null]);
}
function planilha(nome, L, extra) {
  const hb = CAB_BASE.length, hp = cabPag(), header = (extra ? extra.h : []).concat(CAB_BASE, hp);
  const off = extra ? extra.h.length : 0, money = [off + 14, off + 15];
  hp.forEach((h, k) => { if (/R\$/.test(h)) money.push(off + hb + k); });
  const rows = L.map((x, j) => (extra ? extra.f(x, j) : []).concat(linhaBase(x), linhaPag(x)));
  const widths = header.map((h, k) => (k === off + 1 ? 42 : k === off + 3 ? 34 : 14));
  return { name: nome, header, rows, widths, money };
}
async function exporta(nomeArq, aba, L, msgEl, extra) {
  await relerTrat(); // traz as tratativas mais recentes do arquivo compartilhado
  try { baixar(makeXlsx([planilha(aba, L, extra)]), nomeArq); if (msgEl) msgEl.textContent = "Arquivo gerado: " + nomeArq; }
  catch (e) { console.error(e); if (msgEl) msgEl.textContent = "Não foi possível gerar o arquivo agora. Tente novamente."; }
}

/* ---------------- recuperação ---------------- */
const GR = () => { const a2 = P.abrev[2]; return [
  ["Recuperaram", "pagaram em " + a2 + " e estão sem débito vencido", "#16a34a"], ["Pagaram parte", "pagaram em " + a2 + ", mas ainda têm débito vencido", "#17E3CB"],
  ["Ainda não pagaram", "sem pagamento em " + a2 + " e com débito vencido", "#FE952B"], ["Sem débito vencido", "não pagaram, mas não têm conta vencida", "#0027BD"]]; };
let REC = null;
function calcRec(U) {
  if (P.meses.length !== 3) return null;
  const r = { n0: 0, vo0: 0, pag1: 0, vp1: 0, n1: 0, g: [0, 0, 0, 0], v: [0, 0, 0, 0], vo: [0, 0, 0, 0], vd: [0, 0, 0, 0], eco: [0, 0, 0, 0], cid: [{}, {}, {}, {}], lista: [] };
  for (const x of U) {
    const p0 = pagou(x, 0), p1 = pagou(x, 1), p2 = pagou(x, 2);
    if (p0) { r.n0++; r.vo0 += x.vm[0]; if (p1) { r.pag1++; r.vp1 += x.vm[0]; } }
    if (!p0 || p1) continue;
    r.n1++;
    const deve = x.dv > 0, gi = p2 ? (deve ? 1 : 0) : (deve ? 2 : 3);
    r.g[gi]++; r.vo[gi] += x.vm[0]; r.vd[gi] += x.vm[2]; r.eco[gi] += x.eco;
    r.v[gi] += gi < 2 ? x.rp : gi === 2 ? x.dv : 0;
    const c = cap(x.ci || "—"), t = r.cid[gi][c] || (r.cid[gi][c] = [0, 0, 0]); t[0]++; t[1] += x.eco; t[2] += x.dv;
    r.lista.push({ x, g: gi });
  }
  return r;
}
function drawRec(U) {
  const temRec = P.meses.length === 3;
  document.querySelector('#abas [data-aba=rec]').hidden = !temRec;
  if (!temRec) return;
  REC = calcRec(U);
  const R0 = REC, [m0, m1, m2] = P.nomes, [a0, a1, a2] = P.abrev, G = GR(), el = $("rrec");
  $("recIntro").innerHTML = `O que fizeram em <b>${esc(m2)}</b> os condomínios que pagaram em <b>${esc(m0)}</b> e não pagaram em <b>${esc(m1)}</b>: quem quitou, quem pagou parte e quem continua sem pagar.`;
  if (!R0.n1) { el.innerHTML = `<div class="vazio2">Nenhum condomínio (com os filtros atuais) pagou em ${esc(m0)} e deixou de pagar em ${esc(m1)}.</div>`; return; }
  const W = 700, H = 168, top = 6, x1 = 196, x2 = 470, nw = 10, gap = 8, ok = G.map((g, i) => R0.g[i] > 0);
  const k = (H - gap * (ok.filter(Boolean).length - 1)) / R0.n1; let yl = top, yr = top, lk = "", nd = "", lb = "";
  [3, 0, 1, 2].forEach((i) => {
    const g = G[i]; if (!ok[i]) return;
    const h = Math.max(2, R0.g[i] * (H / R0.n1)), hr = Math.max(2, R0.g[i] * k), xm = (x1 + nw + x2) / 2;
    const val = i < 2 ? mi(R0.v[i]) + " pagos" : i === 2 ? mi(R0.v[i]) + " vencido" : "";
    lk += `<path class="lk" data-sg="${i}" fill="${g[2]}" d="M${x1 + nw},${yl} C${xm},${yl} ${xm},${yr} ${x2},${yr} L${x2},${yr + hr} C${xm},${yr + hr} ${xm},${yl + h} ${x1 + nw},${yl + h} Z"/>`;
    nd += `<rect data-sg="${i}" x="${x2}" y="${yr}" width="${nw}" height="${hr}" rx="2" fill="${g[2]}"/>`;
    const cy = yr + hr / 2;
    lb += `<text data-sg="${i}" x="${x2 + nw + 8}" y="${cy - 2}" class="b">${g[0]} · ${nf.format(R0.g[i])} <tspan class="m" dx="2">(${pct(R0.g[i], R0.n1)})</tspan></text><text x="${x2 + nw + 8}" y="${cy + 12}" class="m">${esc(val || g[1])}</text>`;
    yl += h; yr += hr + gap;
  });
  const ln = `<rect x="${x1}" y="${top}" width="${nw}" height="${H}" rx="2" fill="var(--azul)"/><text x="${x1 - 8}" y="${top + H / 2 - 8}" text-anchor="end" class="b">Não pagaram em ${a1}</text><text x="${x1 - 8}" y="${top + H / 2 + 8}" text-anchor="end">${nf.format(R0.n1)} condomínios</text><text x="${x1 - 8}" y="${top + H / 2 + 23}" text-anchor="end" class="m">${pct(R0.n1, R0.n0)} dos que pagaram em ${a0}</text>`;
  const card = (g, cls, d) => `<button type="button" class="tt ${cls}" data-recg="${g}"${R0.g[g] ? "" : " disabled"}><div class="l">${["Recuperados", "Pagaram parte", "Ainda não pagaram"][g]}</div>${cardV(R0.g[g], R0.v[g])}<div class="s">${pct(R0.g[g], R0.n1)} de quem não pagou em ${a1} · ${nf.format(R0.eco[g])} economias</div><div class="d">${d}</div>${R0.g[g] ? '<div class="ab">Ver condomínios e baixar em Excel ›</div>' : ""}</button>`;
  el.innerHTML = `<div class="hd"><h2>Recuperação em ${esc(m2)}</h2><div class="note">Dos ${nf.format(R0.n0)} condomínios que pagaram em ${esc(m0)}, ${nf.format(R0.n1)} não pagaram em ${esc(m1)}. Veja o que cada um fez em ${esc(m2)}. Valor recuperado = pagamentos em ${esc(m2)} de referências anteriores (pendências).</div></div>
${ctxRec(R0, G)}
<div class="tl">${card(0, "", "Quitação integral de débitos")}${card(1, "p", "Quitação parcial de débitos")}${card(2, "n", "Sem pagamento em " + a2 + ", com débito vencido")}
<div class="tot">Total recuperado em ${a2}<br><b>${nf.format(R0.g[0] + R0.g[1])} | ${mi(R0.v[0] + R0.v[1])}</b></div></div>
<div class="sk"><svg viewBox="0 0 ${W} ${H + top * 2}" role="img" aria-label="Fluxo de recuperação: ${G.map((g, i) => g[0] + " " + R0.g[i]).join(", ")}">${lk}${ln}${nd}${lb}</svg></div>`;
}
function ctxRec(r, G) {
  const [a0, a1, a2] = P.abrev, ord = [3, 0, 1, 2];
  const S = [{ n: "Pagaram em " + a1, d: "pagaram em " + a0 + " e em " + a1, c: "#C3C8D9", q: r.pag1, v: r.vp1, sg: "" }]
    .concat(ord.filter((i) => r.g[i] > 0).map((i) => ({ n: G[i][0], d: G[i][1], c: G[i][2], q: r.g[i], v: r.vo[i], sg: i })));
  const claro = (c) => /^#(C3C8D9|17E3CB|FE952B)$/i.test(c);
  const bar = (k, T) => { let n = 0; return `<div class="cb">${S.map((x) => { const w = T ? x[k] / T * 100 : 0, fora = w < 4.5; n = fora ? n + 1 : 0;
    return `<span style="flex:${x[k]} 0 0;background:${x.c}"${x.sg !== "" ? ` data-sg="${x.sg}"` : ` title="${esc(x.n)}: ${esc(x.d)}"`}>${x[k] > 0 ? `<em class="${fora ? "fo" + (n % 2 ? "" : " f2") : claro(x.c) ? "dk" : ""}">${pct(x[k], T)}</em>` : ""}</span>`; }).join("")}</div>`; };
  const vCo = r.vo.reduce((a, b) => a + b, 0), rec = r.v[0] + r.v[1];
  return `<div class="ctx"><div class="ch"><b>O todo: quem pagou em ${a0}</b><span>${nf.format(r.n0)} condomínios · ${mi(r.vo0)} arrecadados em ${a0}</span><em class="zm">em cor: quem não pagou em ${a1}, detalhado no fluxo abaixo ↓</em></div>
<div class="cr"><div class="rl">Condomínios<div class="rn">${nf.format(r.n0)}</div></div>${bar("q", r.n0)}</div>
<div class="cr"><div class="rl">Arrecadação de ${a0}<div class="rn">${mi(r.vo0)}</div></div>${bar("v", r.vo0)}</div>
<div class="lg">${S.map((x) => `<div${x.sg !== "" ? ` data-sg="${x.sg}"` : ""}><i style="background:${x.c}"></i><span><b>${esc(x.n)}</b><br>${nf.format(x.q)} (${pct(x.q, r.n0)}) · ${mi(x.v)} em ${a0} (${pct(x.v, r.vo0)})</span></div>`).join("")}</div>
<div class="cs">Quem não pagou em ${a1} (<b>${nf.format(r.n1)}</b>, ${pct(r.n1, r.n0)} dos condomínios) pagava <b>${mi(vCo)}</b> em ${a0}: <b>${pct(vCo, r.vo0)}</b> da arrecadação do mês. Em ${a2}, já voltaram <b>${mi(rec)}</b> em pendências, o equivalente a <b>${pct(rec, vCo)}</b> do que esses condomínios pagavam em ${a0}.</div></div>`;
}
// tooltip do Sankey: resumo por cidade
(function () {
  const tip = $("sgtip"), el = $("rrec"); let atual = -1;
  function monta(i) {
    if (!REC) return "";
    const rows = Object.entries(REC.cid[i]).sort((a, b) => b[1][0] - a[1][0]), T = rows.reduce((s, r) => [s[0] + r[1][0], s[1] + r[1][1], s[2] + r[1][2]], [0, 0, 0]);
    const l = (r) => `<td>${nf.format(r[0])}</td><td>${nf.format(r[1])}</td><td>${r[2] ? `<b class="dvv">${brl(r[2])}</b>` : "—"}</td>`;
    return `<h4>${GR()[i][0]} · ${nf.format(REC.g[i])} condomínios (${pct(REC.g[i], REC.n1)})</h4><table><thead><tr><th>Cidade</th><th>Condomínios</th><th>Economias</th><th>Débito vencido</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td>${l(v)}</tr>`).join("")}<tr class="t"><td>Total</td>${l(T)}</tr></tbody></table>`;
  }
  function pos(e) { const w = tip.offsetWidth, h = tip.offsetHeight; let x = e.clientX + 16, y = e.clientY + 16; if (x + w > innerWidth - 8) x = e.clientX - w - 16; if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8); tip.style.left = Math.max(8, x) + "px"; tip.style.top = y + "px"; }
  el.addEventListener("mousemove", (e) => { const t = e.target.closest("[data-sg]"); if (!t) { tip.hidden = true; atual = -1; return; }
    const i = +t.dataset.sg; if (i !== atual) { tip.innerHTML = monta(i); atual = i; } tip.hidden = false; pos(e); });
  el.addEventListener("mouseleave", () => { tip.hidden = true; atual = -1; });
})();

/* ---------------- popup de lista (recuperação) ---------------- */
let DLG = null; // { titulo, nota, L, cols, g, arq, aba }
function abreLista(o) { DLG = Object.assign({ top: 15 }, o); drawLista(); const d = $("dlgLista"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
function drawLista() {
  const d = DLG; $("dlgLista").dataset.g = d.g == null ? "" : d.g; if (d.g == null) delete $("dlgLista").dataset.g;
  $("dlgListaH").textContent = d.titulo; $("dlgListaN").textContent = d.nota;
  $("dlgListaT").innerHTML = (d.chips || "") + `<span class="sp"></span><button type="button" class="xbtn" id="dlgListaXl">${esc(d.xlTxt || "Baixar lista completa (Excel)")}</button>`;
  $("dlgListaHd").innerHTML = "<tr>" + d.cols.map((c) => `<th${c[2] ? ' class="num"' : ""}>${c[0]}</th>`).join("") + "</tr>";
  $("dlgListaB").innerHTML = d.L.slice(0, d.top).map((x, j) => "<tr>" + d.cols.map((c) => c[1](x, j)).join("") + "</tr>").join("") || `<tr><td colspan="${d.cols.length}" style="padding:24px;text-align:center;color:var(--muted)">Nenhum condomínio.</td></tr>`;
  $("dlgListaM").innerHTML = d.L.length > d.top ? `Mostrando ${d.top} de ${nf.format(d.L.length)}. <button type="button" class="xbtn ghost sm" id="dlgListaMais">Mostrar mais 30</button>` : "";
}
function abreRec(g) {
  const L = REC.lista.filter((r) => r.g === g).map((r) => r.x).sort((a, b) => (g === 2 ? b.dv - a.dv : b.rp - a.rp));
  const a0 = P.abrev[0], a2 = P.nomes[2];
  const tot = soma(L, (x) => (g === 2 ? x.dv : x.rp));
  const cols = [["#", (x, j) => `<td class="num" style="color:var(--muted)">${j + 1}</td>`], ["Condomínio", nomeCel], ["Ligação", (x) => `<td class="lg">${esc(x.l)}</td>`], ["Cidade", (x) => `<td>${esc(cap(x.ci))}</td>`],
    ["Econ.", (x) => `<td class="num">${nf.format(x.eco)}</td>`, 1], ["Pagou", (x) => `<td class="pg">${chipsX(x)}</td>`], ["Pagou em " + a0, (x) => `<td class="num">${brl(x.vm[0])}</td>`, 1]]
    .concat(g === 2 ? [["Débito vencido", (x) => `<td class="num">${dvTxt(x.dv)}</td>`, 1]] : [["Faturas pagas (NF)", (x) => `<td class="num">${nf.format(x.nf)}</td>`, 1], ["Valor recuperado", (x) => `<td class="num"><b>${brl(x.rp)}</b></td>`, 1], ["Débito vencido", (x) => `<td class="num">${brl(x.dv)}</td>`, 1]])
    .concat([["Tratativa", celTrat], ["Saldo de contas", (x) => `<td class="num">${P.temSdc ? brl(x.sd) + (x.nc ? `<small>${x.nc} conta${x.nc > 1 ? "s" : ""}</small>` : "") : "—"}</td>`, 1]]);
  abreLista({ g, L, cols, titulo: ["Condomínios recuperados em ", "Pagaram parte das pendências em ", "Ainda não pagaram em "][g] + a2,
    nota: nf.format(L.length) + " condomínios · " + brl(tot) + (g === 2 ? " de débito vencido. Pagaram em " + a0 + ", não pagaram em " + P.nomes[1] + " nem em " + a2 + "." : " pagos em pendências (referências anteriores a " + a2 + ")."),
    chips: [0, 1, 2].map((k) => `<button type="button" class="chip" data-recg="${k}" aria-pressed="${k === g}">${["Recuperaram", "Pagaram parte", "Ainda não pagaram"][k]}</button>`).join(""),
    arq: "recuperacao_" + slug(a2) + "_" + slug(["recuperaram", "pagaram parte", "ainda nao pagaram"][g]) + ".xlsx", aba: ["Recuperaram", "Pagaram parte", "Ainda não pagaram"][g] });
}

/* ---------------- cadastro ---------------- */
const CAD = [
  { id: "conf", nome: "A confirmar", cls: "alerta", desc: "Probabilidade média ou baixa, ainda sem avaliação. Confirme ou descarte.", f: (x) => x.p && x.p !== "ALTA" && !aval(x) },
  { id: "fora", nome: "Nome de condomínio fora do critério", cls: "", desc: "Nome indica condomínio, mas a categoria ou as economias não atendem: conferir cadastro (economias, categoria).", f: (x) => !x.p && (!aval(x) || aval(x).s === "duvida") },
  { id: "tit", nome: "Titular não identificado", cls: "", desc: "LOTE NAO CADASTRADO e similares: identificar o titular em campo.", f: (x) => x.mo === "semTitular" && probEf(x) !== "NAO" },
  { id: "cons", nome: "Construtora ou SPE", cls: "", desc: "Prédio novo que pode não ter passado ao condomínio: transferir a titularidade.", f: (x) => x.mo === "construtora" && probEf(x) !== "NAO" },
  { id: "doc", nome: "Condomínio sem CNPJ válido", cls: "", desc: "Alta ou confirmado com documento inválido ou CPF: atualizar o documento.", f: (x) => ["ALTA", "CONF"].includes(probEf(x)) && !/cnpj/i.test(x.doc || "") },
  { id: "cart", nome: "Sem carteira ou curva", cls: "cinza", desc: "Alta ou confirmado sem macrocluster: incluir na carteira.", f: (x) => ["ALTA", "CONF"].includes(probEf(x)) && (!x.mc || x.mc === "-") },
  { id: "aval", nome: "Avaliados no painel", cls: "ok", desc: "Marcados como é condomínio, não é ou em dúvida. Clique no nome para rever.", f: (x) => !!aval(x) },
];
const CAD_UI = {};
let CS = [];
function drawCad() {
  const base = R.L.filter(passaLocal);
  CS = CAD.map((c) => ({ c, L: base.filter(c.f).sort((a, b) => b.dvH - a.dvH || (b.fm || 0) - (a.fm || 0)) }));
  $("abN2").textContent = nf.format(CS[0].L.length);
  const nAv = Object.keys(AJ.lig).length, ss = Object.values(AJ.lig).reduce((o, a) => ((o[a.s] = (o[a.s] || 0) + 1), o), {});
  $("cnote").innerHTML = `Avaliações gravadas: <b>${nf.format(nAv)}</b> (${nf.format(ss.sim || 0)} é condomínio · ${nf.format(ss.nao || 0)} não é · ${nf.format(ss.duvida || 0)} em dúvida) · arquivo <b>${esc(AJ_LOCAL ? "só neste navegador (modo alternativo)" : destino(AJ_CAM))}</b>. Uma ligação pode aparecer em mais de uma oportunidade.`;
  $("ccards").innerHTML = CS.map((s, i) => `<button type="button" class="rc ${s.c.cls}" data-cv="${i}"><div class="l">${esc(s.c.nome)}</div>${cardV(s.L.length, soma(s.L, (x) => x.dvH))}<div class="s">${nf.format(soma(s.L, (x) => x.eco))} economias · faturamento médio ${neg(soma(s.L, (x) => x.fm), mi(soma(s.L, (x) => x.fm)))}</div><div class="d">${esc(s.c.desc.split(":")[0].split(".")[0])}</div></button>`).join("");
  $("cviews").innerHTML = CS.map((s, i) => {
    const u = CAD_UI[s.c.id] || (CAD_UI[s.c.id] = { q: "", top: 10, open: false });
    return `<details class="card full accs" id="cv${i}"${u.open ? " open" : ""}><summary><div class="sh"><h2>${esc(s.c.nome)}</h2><div class="ss">${nf.format(s.L.length)} ligações · ${nf.format(soma(s.L, (x) => x.eco))} economias · ${mi(soma(s.L, (x) => x.dvH))} de débito vencido · ${esc(s.c.desc)}</div><div class="rz">${porCidade(s.L) || "—"}</div></div><div class="acts"><button type="button" class="xbtn" data-cx="${i}">Exportar em Excel</button>${TG()}</div></summary>
<div class="tools"><input type="search" data-cq="${i}" value="${esc(u.q)}" placeholder="Buscar nome, ligação, bairro ou executivo" aria-label="Buscar nome, ligação, bairro ou executivo"></div>
<div class="tw"><table><thead><tr><th>#</th><th>Nome</th><th>Ligação</th><th>Cidade</th><th>Categoria</th><th class="num">Econ.</th><th>Documento</th><th class="num">Média fat.</th><th class="num">Débito vencido</th><th>Tratativa</th><th>Avaliação</th></tr></thead><tbody id="cvb${i}"></tbody></table></div>
<div class="more"><span id="cvc${i}"></span><button type="button" class="xbtn ghost sm" data-cmais="${i}">Mostrar mais 20</button></div><div class="msg" id="cvm${i}" role="status"></div></details>`;
  }).join("");
  CS.forEach((_, i) => drawCadView(i));
}
const avBtns = (x) => { const a = aval(x), s = a ? a.s : ""; return `<span class="av"><button type="button" class="sim" data-av="sim" data-l="${esc(x.l)}" aria-pressed="${s === "sim"}" title="É condomínio">É</button><button type="button" class="nao" data-av="nao" data-l="${esc(x.l)}" aria-pressed="${s === "nao"}" title="Não é condomínio">Não é</button><button type="button" class="dv" data-av="duvida" data-l="${esc(x.l)}" aria-pressed="${s === "duvida"}" title="Em dúvida (verificar em campo)">?</button></span>`; };
function listaCad(i) { const s = CS[i], q = CAD_UI[s.c.id].q.toLowerCase(); return s.L.filter((x) => !q || buscaTxt(x).includes(q)); }
function drawCadView(i) {
  const L = listaCad(i), u = CAD_UI[CS[i].c.id], n = Math.min(u.top, L.length);
  $("cvb" + i).innerHTML = L.slice(0, n).map((x, j) => `<tr><td class="num" style="color:var(--muted)">${j + 1}</td>${nomeCel(x)}<td class="lg">${esc(x.l)}</td><td>${esc(cap(x.ci))}</td><td>${esc(x.cat)}<small>${esc(x.ut)}</small></td><td class="num">${nf.format(x.eco)}</td><td>${esc(x.doc)}</td><td class="num">${x.fm ? neg(x.fm, brl(x.fm)) : "—"}</td><td class="num">${dvTxt(x.dvH)}</td>${celTrat(x)}<td>${avBtns(x)}</td></tr>`).join("")
    || `<tr><td colspan="11" style="padding:24px;text-align:center;color:var(--muted)">Nada aqui com os filtros atuais.</td></tr>`;
  $("cvc" + i).textContent = L.length ? `${n} de ${nf.format(L.length)}, do maior débito vencido para o menor (depois, maior faturamento médio).` : "";
  document.querySelector(`[data-cmais="${i}"]`).hidden = n >= L.length;
}

/* ---------------- ficha e avaliação ---------------- */
let FICHA = null;
function abreFicha(l) {
  const x = R.L.find((y) => y.l === l); if (!x) return; FICHA = x;
  const a = aval(x) || {};
  $("fichaH").textContent = x.c || "(sem nome)";
  $("fichaN").innerHTML = `Ligação <b>${esc(x.l)}</b> · ${ppTag(x)} · ${esc(MOT[x.mo] || x.fo || "")}`;
  const it = (t, v) => `<div><dt>${t}</dt><dd>${v === "" || v == null ? "—" : v}</dd></div>`;
  $("fichaB").innerHTML = `<dl>${it("Categoria", esc(x.cat) + (x.sub && x.sub !== x.cat ? " · " + esc(x.sub) : ""))}${it("Utilização", esc(x.ut))}${it("Economias", nf.format(x.eco))}
${it("Documento", esc(x.doc))}${it("Carteira · curva", esc(x.mc) + " · " + esc(x.cu))}${it("Medidor", esc(x.md))}
${it("Cidade · bairro", esc(cap(x.ci)) + " · " + esc(cap(x.ba)))}${it("Responsável (Carteira Executiva)", esc(exT(x, 1)))}${it("Endereço", esc(x.en))}${it("Situação da ligação", esc(x.sl))}
${it("Média faturamento", x.fm ? neg(x.fm, brl(x.fm)) : "")}${it("Média arrecadação", x.am ? neg(x.am, brl(x.am)) : "")}${it("Pagou", P.meses.length ? chipsX(x) : "")}
${P.refs.map((r, k) => it("Fatura " + r, x.fr[k][0] === null ? "sem fatura" : brl(x.fr[k][0]) + " · " + RST[x.fr[k][3]] + (x.fr[k][3] === 0 ? ' · <b class="dvv">⚠ aberto ' + brl(x.fr[k][2]) + "</b>" : "") + ((x.fr[k][4] || []).length ? " · pago em " + x.fr[k][4].map((p) => ab(p[0]) + " " + brl(p[1])).join(", ") : ""))).join("")}
${it("Saldo de contas", P.temSdc ? brl(x.sd) + (x.nc ? " · " + x.nc + " contas" : "") : "")}${it("Débito vencido", dvTxt(x.dv))}${it("Tratativa", chipTrat(x))}</dl>
<div class="fb"><h3>É condomínio?</h3>
<div class="av"><button type="button" class="sim" data-fs="sim" aria-pressed="${a.s === "sim"}">É condomínio</button><button type="button" class="nao" data-fs="nao" aria-pressed="${a.s === "nao"}">Não é</button><button type="button" class="dv" data-fs="duvida" aria-pressed="${a.s === "duvida"}">Em dúvida</button><button type="button" data-fs="">Limpar</button></div>
<div class="g2"><div><label for="fNome">Nome correto (se for diferente)</label><input id="fNome" value="${esc(a.nome || "")}"></div><div><label for="fCnpj">CNPJ (se souber)</label><input id="fCnpj" value="${esc(a.cnpj || "")}" inputmode="numeric"></div></div>
<label for="fObs">Observação</label><textarea id="fObs" rows="2">${esc(a.obs || "")}</textarea>
<div class="g2"><div><label for="fQuem">Seu nome</label><input id="fQuem" value="${esc(QUEM)}"></div><div style="display:flex;align-items:flex-end;gap:10px"><button type="button" class="btn" id="fSalva">Salvar</button><span class="msg" id="fMsg" role="status"></span></div></div>
${a.em ? `<div class="hist">Última avaliação: ${esc({ sim: "é condomínio", nao: "não é", duvida: "em dúvida" }[a.s] || "")} · ${esc(a.por || "sem nome")} · ${new Date(a.em).toLocaleString("pt-BR")}${(a.hist || []).length ? " · " + a.hist.length + " anterior(es)" : ""}</div>` : ""}
</div>`;
  FICHA_S = a.s || "";
  const d = $("dlgFicha"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
}
let FICHA_S = "";
async function salvarAval(l, dados) {
  const agora = new Date().toISOString();
  const aplica = (d) => {
    d.versao = 1; d.lig = d.lig || {};
    if (AJ_MIGRA) { d.lig = Object.assign({}, AJ.lig, d.lig); AJ_MIGRA = false; }
    const old = d.lig[l];
    const vazio = !dados.s && !dados.obs && !dados.nome && !dados.cnpj;
    const hist = old ? (old.hist || []).concat([{ s: old.s, obs: old.obs || "", por: old.por || "", em: old.em }]).slice(-10) : [];
    if (vazio) { if (old) { d.removidos = (d.removidos || []).concat([{ l, s: old.s, por: QUEM, em: agora }]).slice(-500); delete d.lig[l]; } }
    else d.lig[l] = Object.assign({}, dados, { por: QUEM, em: agora }, hist.length ? { hist } : {});
    return d;
  };
  try {
    if (!AJ_LOCAL && pasta) AJ = await pasta.atualizarJson(AJ_CAM, aplica);
    else { AJ = aplica(AJ); lsSet("ajustes", JSON.stringify(AJ)); }
    redesenha();
    aviso(AJ_LOCAL ? "Avaliação salva neste navegador (modo alternativo)." : "Avaliação salva em " + destino(AJ_CAM) + ".");
    return true;
  } catch (e) {
    console.error(e);
    aviso("Não consegui gravar a avaliação na pasta (" + (e && e.message || e) + "). Confira a permissão de gravação e tente de novo.", true);
    return false;
  }
}

/* ---------------- filtros, regras, rodapé ---------------- */
function montaFiltros() {
  const U = R.L.filter(noUniverso);
  const cnt = (k) => U.filter((x) => probEf(x) === k).length;
  $("fProb").innerHTML = PROB.map(([k, n]) => `<button type="button" class="chip" data-fp="${k}" aria-pressed="${F.prob.has(k)}">${n} <em>${nf.format(cnt(k))}</em></button>`).join("");
  const opts = (k, rot) => { const v = [...new Set(U.map((x) => x[k]).filter((s) => s && s !== "-"))].sort(); return `<option value="">${rot}</option>` + v.map((s) => `<option value="${esc(s)}"${F[k === "ci" ? "cid" : "cart"] === s ? " selected" : ""}>${esc(k === "ci" ? cap(s) : s)}</option>`).join(""); };
  $("fCid").innerHTML = opts("ci", "Todas as cidades"); $("fCart").innerHTML = opts("mc", "Todas as carteiras");
}
function regras() {
  const T = Classificacao.TERMOS, lst = (a) => a.map((t) => `<code>${esc(t.replace(/\*/g, "…"))}</code>`).join(" ");
  $("regras").innerHTML = `<h3>Fonte</h3><p>Base de matrículas <code>Base_Mat.*.xlsx</code> (a mais recente${P.bd ? ": " + esc(P.bd.nome) : ""}), só Superintendência Leste. Pagamentos, faturas e saldo vêm da arrecadação mensal, da fatura de ciclo e do saldo de contas, ligados pelo número da ligação.</p>
<h3>Filtro obrigatório</h3><p>CATEGORIA = RESIDENCIAL ou COMERCIAL e Eco_total ≥ ${Classificacao.ECO_MIN}. Quem tem nome de condomínio mas não atende vai para <b>Cadastro › Nome de condomínio fora do critério</b>.</p>
<h3>Probabilidade (na ordem em que a regra é aplicada)</h3>
<table><thead><tr><th>Situação</th><th>Probabilidade</th></tr></thead><tbody>
<tr><td>Titular não identificado (LOTE NAO CADASTRADO, AO CONSUMIDOR, REALIZE SEU CADASTRO…): verificar em campo</td><td>Média</td></tr>
<tr><td>Nome com termo forte, com ou sem CNPJ válido</td><td>Alta</td></tr>
<tr><td>Construtora, incorporadora, SPE ou engenharia: prédio novo ainda não passado ao condomínio</td><td>Média</td></tr>
<tr><td>CNPJ válido com nome de empresa (LTDA, S/A, hotel, escola, clínica, imobiliária…): conferir</td><td>Média</td></tr>
<tr><td>CNPJ válido sem nome de empresa</td><td>Alta</td></tr>
<tr><td>Sem CNPJ válido, nome com termo fraco</td><td>Média</td></tr>
<tr><td>Nome de empresa sem CNPJ válido</td><td>Baixa</td></tr>
<tr><td>Pessoa física ou sem indício no nome (pode ser vila ou casa de cômodos)</td><td>Baixa</td></tr></tbody></table>
<p><b>Termos fortes:</b> ${lst(T.forte)}</p><p><b>Termos fracos:</b> ${lst(T.fraco)}</p><p><b>Titular não identificado:</b> ${lst(T.semTitular)}</p><p><b>Construtora:</b> ${lst(T.construtora)}</p><p><b>Nome de empresa:</b> ${lst(T.empresa)}</p>
<p>Nomes comparados em maiúsculas, sem acento e em palavra inteira; "…" = qualquer final (COND… pega CONDOMINIO).</p>
<h3>Avaliação no painel</h3><p>"É condomínio" vira <b>Confirmado</b> (entra mesmo se estiver fora do critério); "Não é" tira a ligação de todas as contas; "Em dúvida" mantém a probabilidade da regra. As avaliações ficam em <code>Registros JSON\\ajustes_condominios.json</code> na pasta conectada, com quem avaliou, quando e o histórico.</p>
<h3>Pagamento e débito</h3><ul>
<li>Janela: 3 meses seguidos de arrecadação, escolhidos no botão 📅 (padrão: os 3 mais recentes)${P.meses.length ? " (" + P.nomes.join(", ") + ")" : ""}. Pagou no mês = pagamento Quitada / a maior / a menor, com Data Crédito no mês.</li>
<li>Débito vencido = maior valor entre o Saldo de contas e a soma das faturas da janela vencidas e não pagas (tolerância R$ 0,50). Sem débito vencido, o condomínio sai do radar.</li>
<li>Visões exclusivas pelo padrão de pagamento; nas visões "Parou em ${esc(P.nomes[2] || "M")}" e "Pagou só ${esc(P.nomes[1] || "M-1")}" só entra quem já tem a fatura do mês vencida e em aberto.</li>
<li>Ordem dos cards: primeiro quem não paga (sem pagamento nos 3 meses, parou de pagar), depois quem pula pagamento, e por último quem voltou a pagar ou paga todo mês. O card clicado escolhe a lista.</li>
<li>Referências puladas: cada pagamento é ligado à referência que ele quita pelas colunas Mês e Ano (C e D) do Acomp. de Arrecadação. Na fatura aparece em que mês ela foi paga ("paga em dez"), e nas visões de quem voltou a pagar o resumo conta quem pagou referências atrasadas e quem pagou depois a fatura do mês pulado.</li>
<li>Tratativas: clique no status (Pendente / Em andamento / Recuperado) em qualquer lista para registrar, escolhendo um plano de ação (Contato, Visita, Corte, Acordo ou Previsão) e escrevendo o texto. Ficam em <code>HOST_BASES\\Registros JSON\\tratativas_clientes.json</code>, o mesmo arquivo do One Page do DRE_ARREC: o que for registrado lá aparece aqui e vice-versa (o painel relê o arquivo ao abrir a tratativa, ao baixar Excel e ao voltar para a aba). Cada registro guarda data e hora, plano, texto, quem registrou e o débito vencido na hora. O status vale para o mês atual da janela: Pendente = sem tratativa no mês; Em andamento = com tratativa no mês e débito vencido; Recuperado = com tratativa no mês e sem débito vencido. A barra do Radar conta os pendentes entre os 30 maiores débitos (com os filtros da tela).</li>
<li>Vários arquivos de arrecadação do mesmo mês (ex.: "26.12 - Acomp. de Arrecadação R1" e "R4") são somados.</li>
<li>Recuperação: quem pagou em ${esc(P.abrev[0] || "M-2")} e não pagou em ${esc(P.abrev[1] || "M-1")}. Recuperou = pagou em ${esc(P.abrev[2] || "M")} e está sem débito; pagou parte = pagou e ainda deve; ainda não pagou = sem pagamento e com débito. Valor recuperado = pagamentos em ${esc(P.abrev[2] || "M")} de referências anteriores.</li></ul>`;
}
function rodape() {
  $("rodape").innerHTML = `Painel v${VERSAO_PAINEL} · Bases: ${esc(P.fontes.join(", "))}${P.bd ? ` · Base_Mat: ${nf.format(P.bd.leste)} ligações da Leste lidas${P.bd.semSup ? " (sem coluna de superintendência: todas consideradas)" : ""}` : ""}${P.pendentes ? ` · ${nf.format(P.pendentes)} linhas da prévia de faturamento ainda não liberadas (fora do valor)` : ""}.`;
}
/* faixa "Atualizar bases" (padrão DRE_ARREC): resumida ao abrir; o clique mostra o detalhe de cada base */
let FRESCOR_ABERTO = false;
const isoLocal = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function duEntre(a, b) { // dias úteis (seg a sex) depois de a até b
  let n = 0; for (let d = new Date(a + "T12:00:00"); ; ) { d.setDate(d.getDate() + 1); if (isoLocal(d) > b) break; if (d.getDay() % 6) n++; }
  return n;
}
function checkBases() {
  const B = (R && R.per.bases) || {}, hoje = new Date(), hj = isoLocal(hoje);
  const dia = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const hora = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const itens = [];
  const diaria = (nome, L, extra, dica) => {
    if (!L || !L.length) { itens.push({ nome, freq: "diária", estado: "falta", alerta: "não encontrada", texto: "", arq: [], dica }); return; }
    const m = Math.max(...L.map((a) => a.mod || 0)), mod = m ? new Date(m) : null, atraso = mod ? duEntre(isoLocal(mod), hj) : null;
    const estado = atraso == null ? "atencao" : atraso === 0 ? "ok" : atraso === 1 ? "atencao" : "velha";
    itens.push({ nome, freq: "diária", estado, alerta: atraso >= 2 ? atraso + " dias úteis sem atualizar" : atraso === 1 ? "atualizar hoje" : "",
      texto: (extra ? extra + " · " : "") + L.length + " arquivo" + (L.length > 1 ? "s" : "") + " · " + (!mod ? "data desconhecida" : isoLocal(mod) === hj ? "salvo hoje " + hora(mod) : "salvo em " + dia(mod)),
      arq: L.slice().sort((a, b) => (b.mod || 0) - (a.mod || 0)).map((a) => a.nome + (a.mod ? " (salvo em " + dia(new Date(a.mod)) + ")" : "")), dica });
  };
  // Acomp. de Arrecadação: diária; arquivos do mesmo mês (R1, R4...) são somados
  const arr = B.arr || [], ult = arr.length ? arr.map((a) => a.mes).sort().pop() : "", noMes = arr.filter((a) => a.mes === ult);
  const ci = R && R.per.corteM ? R.per.corteM[R.per.todos.length - 1] : "";
  diaria("Acomp. de Arrecadação", noMes, ult ? Motor.AB[+ult.slice(5) - 1] + "/" + ult.slice(2, 4) + (ci ? " até " + ci.slice(8, 10) + "/" + ci.slice(5, 7) : "") + (noMes.length > 1 ? " (somados)" : "") : "",
    "\"AA.MM - Acomp. de Arrecadação….csv\" (em qualquer subpasta da HOST_BASES)\nAtualização diária. Vários arquivos do mesmo mês (ex.: R1 e R4) são somados.\nMeses na pasta: " + [...new Set(arr.map((a) => a.mes))].sort().map((m) => Motor.AB[+m.slice(5) - 1] + "/" + m.slice(2, 4)).join(", "));
  if (ult && ult < hj.slice(0, 7)) { const it = itens[itens.length - 1]; it.estado = "velha"; it.alerta = "falta a arrecadação de " + Motor.AB[hoje.getMonth()]; }
  const fat = B.fat || [], uc = fat.length ? fat.map((a) => a.ciclo).sort().pop() : "";
  diaria("Faturamento", fat.filter((a) => a.ciclo === uc), uc ? "ciclo " + uc.slice(5) + "/" + uc.slice(2, 4) : "",
    "\"Fatura de ciclo MM-AAAA….csv\" (em qualquer subpasta da HOST_BASES)\nAtualização diária: faturas e vencimentos (débito vencido).");
  diaria("Saldo de contas", B.sdc, R && R.per.sdcData ? "posição " + R.per.sdcData.slice(0, 5) : "",
    "\"Saldo de contas - Vencido DD.MM.xlsx\" (em qualquer subpasta da HOST_BASES)\nAtualização diária: saldo vencido de cada ligação." + (R && R.per.sdcMotivo ? "\nNão usado: " + R.per.sdcMotivo : ""));
  // Base_Mat: mensal (espera uma base gravada no mês corrente)
  const bd = (B.bd || [])[0];
  if (bd) { const mod = bd.mod ? new Date(bd.mod) : null, ok = mod && isoLocal(mod).slice(0, 7) === hj.slice(0, 7);
    itens.push({ nome: "Base de matrículas", freq: "mensal", estado: ok ? "ok" : "atencao", alerta: ok ? "" : "base de mês anterior", texto: mod ? "salva em " + dia(mod) + "/" + mod.getFullYear() : "", arq: [bd.nome],
      dica: "Base_Mat.*.xlsx (a mais recente, em qualquer subpasta da HOST_BASES)\nAtualização mensal: universo de condomínios e classificação." }); }
  // Carteira Executiva: mensal (mesma regra do DRE_ARREC, em carteira.js)
  if (window.Carteira) { const it = Carteira.itemAviso(B.car, hoje); if (R && R.per.carMotivo) { it.estado = it.estado === "ok" ? "atencao" : it.estado; it.dica += "\nCom problema: " + R.per.carMotivo; } itens.push(it); }
  return itens;
}
const dicaBase = (x) => [x.nome + (x.texto ? " · " + x.texto : "") + (x.alerta ? " · " + x.alerta : ""),
  x.arq && x.arq.length ? (x.arq.length > 1 ? "Arquivos:\n  " + x.arq.join("\n  ") : "Arquivo: " + x.arq[0]) : "Arquivo: nenhum encontrado", x.dica].filter(Boolean).join("\n");
function avisoAtual() {
  const el = $("atual"), itens = checkBases();
  const pior = itens.some((x) => x.estado === "velha") ? "velha" : itens.some((x) => x.estado !== "ok") ? "atencao" : "ok";
  const acoes = itens.filter((x) => x.estado === "velha" || x.estado === "atencao").map((x) => x.nome), faltam = itens.filter((x) => x.estado === "falta").map((x) => x.nome);
  const titulo = pior === "ok" ? "Bases em dia ✓" : [acoes.length ? "Atualizar: " + acoes.join(", ") : "", faltam.length ? "Não encontrada: " + faltam.join(", ") : ""].filter(Boolean).join(" · ");
  el.className = "frescor " + pior + (FRESCOR_ABERTO ? " aberto" : "");
  el.innerHTML = `<button type="button" class="fr-resumo" aria-expanded="${FRESCOR_ABERTO}" title="${esc(titulo)} · clique para ${FRESCOR_ABERTO ? "fechar" : "ver"} o detalhe das bases"><span class="fr-pontos">${itens.map((x) => `<span class="fr-p ${x.estado}" title="${esc(dicaBase(x))}"><i></i>${esc(x.nome)}</span>`).join("")}</span><span class="fr-seta">${FRESCOR_ABERTO ? "▴ fechar" : "▾ detalhes"}</span></button>`
    + (FRESCOR_ABERTO ? `<div class="fr-det">${itens.map((x) => `<span class="fr-item ${x.estado}" title="${esc(dicaBase(x))}"><i></i><b>${esc(x.nome)}</b><em>${esc(x.freq)}</em>${x.texto ? `<span>${esc(x.texto)}</span>` : ""}${x.alerta ? `<strong>${esc(x.alerta)}</strong>` : ""}</span>`).join("")}</div>` : "");
  el.querySelector(".fr-resumo").onclick = () => { FRESCOR_ABERTO = !FRESCOR_ABERTO; avisoAtual(); };
  el.hidden = false;
}

/* ---------------- janela de 3 meses ---------------- */
let FIM = -1, JSEL = -1;            // índice (em R.per.todos) do mês atual aplicado e do escolhido no popup
const ymNome = (ym) => Motor.MESES[+ym.slice(5) - 1] + "/" + ym.slice(0, 4);
const ymAb = (ym) => Motor.AB[+ym.slice(5) - 1] + "/" + ym.slice(2, 4);
const brD = (d) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "");
function aplicaJanela(fi) {
  const T = R.per.todos, ok = Motor.atuaisPossiveis(R.per);
  if (!ok.includes(fi)) fi = ok.length ? ok[ok.length - 1] : T.length - 1;
  FIM = fi; if (T[fi]) lsSet("fim", T[fi]);
  P = Object.assign({}, R.per, Motor.janela(R, fi));
  RS_UI_reset();
  $("stamp").textContent = "Posição em " + brD(P.pos) + (P.passado ? " (fim de " + P.nomes[2] + ")" : "") + (P.corte && !P.passado ? " · pagamentos até " + P.corte : "");
  jResumo(); regras(); redesenha();
}
function RS_UI_reset() { Object.keys(RS_UI).forEach((k) => { RS_UI[k].top = 10; }); }
function jResumo() {
  const el = $("jBtn");
  if (!P.meses.length) { el.hidden = true; return; }
  el.hidden = false; el.classList.toggle("passado", P.passado);
  el.innerHTML = `<span class="ji" aria-hidden="true">📅</span><span class="jm">${P.abrev.map((a, k) => `<b class="r${k}">${a}</b>`).join('<i>→</i>')}<small>/${P.meses[P.meses.length - 1].slice(2, 4)}</small></span>` +
    `<span class="jp">${P.passado ? "janela passada · posição " + brD(P.pos).slice(0, 5) + " · sem Saldo de contas" : "posição " + brD(P.pos).slice(0, 5) + (P.corte ? " · pagos até " + P.corte : "")}</span>${TG()}`;
  el.title = "Trocar os 3 meses comparados";
}
function janelaDe(fi) { // a janela que terminaria em fi, sem aplicar
  const T = R.per.todos, W = [T[fi]]; while (W.length < 3 && T.indexOf(Motor.mesAnt(W[0])) >= 0) W.unshift(Motor.mesAnt(W[0]));
  return W;
}
function abreJanela() { JSEL = FIM; drawJanela(); const d = $("dlgJan"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
function drawJanela() {
  const per = R.per, T = per.todos, ok = new Set(Motor.atuaisPossiveis(per)), W = janelaDe(JSEL), ult = JSEL === T.length - 1;
  const anos = [...new Set(T.map((m) => m.slice(0, 4)))];
  // de cada ano mostra os 12 meses; os que não têm arrecadação ficam apagados
  $("jMeses").innerHTML = anos.map((a) => `<div class="jano"><div class="jy">${a}</div><div class="jgr">${Motor.AB.map((ab, k) => {
    const ym = a + "-" + String(k + 1).padStart(2, "0"), i = T.indexOf(ym), r = W.indexOf(ym), pode = ok.has(i);
    const dica = i < 0 ? "Sem arrecadação na pasta" : pode ? "Comparar " + janelaDe(i).map(ymAb).join(" → ") : "Faltam os 2 meses anteriores na pasta";
    return `<button type="button" class="jmes${r >= 0 ? " r" + r : ""}${i < 0 ? " sem" : ""}" ${pode ? `data-jm="${i}"` : "disabled"} title="${esc(dica)}"><span>${ab}</span><small>${r >= 0 ? ["partida", "transição", "atual"][r] : ""}</small></button>`;
  }).join("")}</div></div>`).join("");
  // detalhe dos meses da janela escolhida
  const U = R.L.filter(noUniverso), uBits = W.map((m) => T.indexOf(m));
  const linhas = W.map((m, r) => {
    const k = uBits[r], pagou = U.filter((x) => x.raw.pm & (1 << k)), v = soma(pagou, (x) => x.raw.vm[k]);
    const arqs = per.arqMes[m] || [], c = per.corteM[k];
    return `<tr><td><span class="jtag r${r}">${["Partida", "Transição", "Atual"][r]}</span></td><td><b>${esc(ymNome(m))}</b></td><td class="num">${nf.format(pagou.length)} <small>(${pct(pagou.length, U.length)})</small></td><td class="num">${mi(v)}</td><td>${c ? "até " + c.slice(8, 10) + "/" + c.slice(5, 7) : "—"}</td><td class="arq">${arqs.map(esc).join("<br>") || "—"}</td></tr>`;
  }).join("");
  const fim = W[W.length - 1], pos = ult ? per.hoje : (() => { const [a, m] = fim.split("-").map(Number); return fim + "-" + String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0"); })();
  const cic = ult ? per.ciclos.filter((c) => c > W[0]).slice(0, 3) : per.ciclos.filter((c) => c > W[0] && c <= fim);
  const falta = []; for (let c = Motor.mesSeg(W[0]); c <= fim; c = Motor.mesSeg(c)) if (!per.ciclos.includes(c)) falta.push(c);
  $("jDet").innerHTML = `<table class="jt"><thead><tr><th>Papel</th><th>Mês</th><th class="num">Condomínios que pagaram</th><th class="num">Valor pago</th><th>Créditos</th><th>Arquivo de arrecadação</th></tr></thead><tbody>${linhas}</tbody></table>
<ul class="jinfo">
<li><b>Faturas usadas no débito vencido:</b> ${cic.length ? cic.map((c) => esc(c.slice(5) + "/" + c.slice(0, 4)) + ` <small>(${(per.arqCic[c] || []).map(esc).join(", ")})</small>`).join(" · ") : "nenhuma"}${falta.length ? ` <span class="jw">· falta na pasta: ${falta.map((c) => "Fatura de ciclo " + c.slice(5) + "-" + c.slice(0, 4)).join(", ")}</span>` : ""}</li>
<li><b>Posição:</b> ${brD(pos)}${ult ? " (hoje)" : " (último dia de " + esc(ymNome(fim)) + ")"}. Vencida = vencimento antes dessa data e não paga até ela.</li>
<li><b>Saldo de contas:</b> ${ult ? (per.temSdc ? "usado" + (per.sdcData ? " (" + esc(per.sdcData) + ")" : "") : "não usado" + (per.sdcMotivo ? " (" + esc(per.sdcMotivo) + ")" : "")) : '<span class="jw">não usado: é a foto de hoje e não mostra o débito de ' + esc(ymNome(fim)) + ". O débito vencido vem só das faturas.</span>"}</li>
<li><b>Universo:</b> ${nf.format(U.length)} condomínios (sem filtros de probabilidade, cidade e carteira). O Cadastro não muda com a janela: mostra sempre o débito de hoje.</li>
</ul>`;
  $("jSel").textContent = W.map(ymAb).join(" → ");
  $("jAplica").disabled = JSEL === FIM;
}

/* ---------------- redesenho geral ---------------- */
function redesenha() {
  if (!R) return;
  lembraAbertos();
  const U = filtrado();
  $("fRes").innerHTML = `<b>${nf.format(U.length)}</b> condomínios · ${nf.format(soma(U, (x) => x.eco))} economias · <b class="dvv">${mi(soma(U, (x) => x.dv))}</b> de débito vencido`;
  montaFiltros();
  drawRadarTudo(U);
  $("abN0").textContent = RS.length ? nf.format(RS.reduce((a, s) => a + s.L.length, 0)) : "";
  drawRec(U);
  $("abN1").textContent = REC && REC.n1 ? nf.format(REC.g[0]) : "";
  drawCad();
  if (FICHA && $("dlgFicha").open) abreFicha(FICHA.l);
  mostraAba(ABA);
}
function lembraAbertos() {
  CS.forEach((s, i) => { const d = $("cv" + i); if (d && CAD_UI[s.c.id]) CAD_UI[s.c.id].open = d.open; });
}
let ABA = lsGet("aba") || "radar";
function mostraAba(a, rolar) {
  const ok = [...document.querySelectorAll("#abas [data-aba]")].filter((b) => !b.hidden).map((b) => b.dataset.aba);
  if (!ok.includes(a)) a = ok[0]; ABA = a; lsSet("aba", a);
  document.querySelectorAll("#abas [data-aba]").forEach((b) => b.setAttribute("aria-selected", b.dataset.aba === a));
  document.querySelectorAll("main .aba").forEach((el) => (el.hidden = el.dataset.aba !== a));
  $("filtros").hidden = a === "par";
  if (rolar) { const t = $("abas").getBoundingClientRect().top + scrollY; if (scrollY > t) scrollTo({ top: t, behavior: "smooth" }); }
}

/* ---------------- eventos ---------------- */
document.addEventListener("click", async (e) => {
  const t = e.target;
  const aba = t.closest("#abas [data-aba]"); if (aba) { mostraAba(aba.dataset.aba, 1); return; }
  if (t.closest("#jBtn")) { abreJanela(); return; }
  const tb = t.closest("[data-trat]"); if (tb) { abreTrat(tb.dataset.trat); return; }
  if (t.closest("#tBar")) { abreRadarTrat("pend"); return; }
  const trg = t.closest("[data-trg]"); if (trg) { abreRadarTrat(trg.dataset.trg); return; }
  const pl = t.closest("#tratB .plano"); if (pl) { document.querySelectorAll("#tratB .plano").forEach((b) => b.setAttribute("aria-checked", b === pl));
    const pb = $("tPrevBox"); if (pb) { pb.hidden = pl.dataset.plano !== "Previsão"; if (!pb.hidden && !$("tPrev").value) $("tPrev").focus(); } return; }
  if (t.id === "tSalva") { await salvarTrat(); return; }
  const jm = t.closest("[data-jm]"); if (jm) { JSEL = +jm.dataset.jm; drawJanela(); return; }
  if (t.id === "jUlt") { JSEL = R.per.todos.length - 1; if (!Motor.atuaisPossiveis(R.per).includes(JSEL)) JSEL = FIM; drawJanela(); return; }
  if (t.id === "jAplica") { $("dlgJan").close(); aplicaJanela(JSEL); return; }
  const fp = t.closest("[data-fp]");
  if (fp) { const k = fp.dataset.fp; if (F.prob.has(k)) F.prob.delete(k); else F.prob.add(k); lsSet("prob", [...F.prob].join(",")); redesenha(); return; }
  if (t.closest("summary .acts .xbtn")) e.preventDefault();
  const rv = t.closest("[data-rv]"); if (rv) { RSEL = RS[+rv.dataset.rv].v.id; lsSet("rsel", RSEL); drawRadarTudo(filtrado()); return; }
  const cv = t.closest("[data-cv]"); if (cv) { const d = $("cv" + cv.dataset.cv); d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  const rx = t.closest("[data-rx]");
  if (rx) { const i = +rx.dataset.rx, s = RS[i], u = RS_UI[s.v.id]; exporta("condominios_radar_" + slug(s.v.nome) + (u.cid ? "_" + slug(u.cid) : "") + ".xlsx", "Visão " + s.v.id, listaView(i), $("rvm" + i), { h: ["Ranking (débito)"], f: (x, j) => [j + 1] }); return; }
  const cx = t.closest("[data-cx]");
  if (cx) { const i = +cx.dataset.cx; exporta("condominios_cadastro_" + CS[i].c.id + ".xlsx", CS[i].c.nome.slice(0, 31), listaCad(i), $("cvm" + i), { h: ["Ranking"], f: (x, j) => [j + 1] }); return; }
  const rt = t.closest("[data-rtop]"); if (rt) { abreTop(+rt.dataset.rtop); return; }
  const cm = t.closest("[data-cmais]"); if (cm) { const i = +cm.dataset.cmais; CAD_UI[CS[i].c.id].top += 20; drawCadView(i); return; }
  const rg = t.closest("[data-recg]"); if (rg && !rg.disabled) { abreRec(+rg.dataset.recg); return; }
  if (t.id === "dlgListaXl") { exporta(DLG.arq, DLG.aba, DLG.L, $("dlgListaM"), DLG.extra || { h: ["Ranking", "Situação em " + P.abrev[2]], f: (x, j) => [j + 1, DLG.aba] }); return; }
  if (t.id === "dlgListaMais") { DLG.top += 30; drawLista(); return; }
  const fi = t.closest("[data-ficha]"); if (fi) { abreFicha(fi.dataset.ficha); return; }
  const av = t.closest("[data-av]");
  if (av) { const l = av.dataset.l, a = AJ.lig[l] || {}, s = av.getAttribute("aria-pressed") === "true" ? "" : av.dataset.av;
    av.disabled = true; await salvarAval(l, { s, obs: a.obs || "", nome: a.nome || "", cnpj: a.cnpj || "" }); av.disabled = false; return; }
  const fs = t.closest("[data-fs]");
  if (fs) { FICHA_S = fs.dataset.fs; document.querySelectorAll("[data-fs]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.fs !== "" && b.dataset.fs === FICHA_S)); return; }
  if (t.id === "fSalva") {
    QUEM = $("fQuem").value.trim(); lsSet("quem", QUEM);
    $("fMsg").textContent = "Gravando...";
    const ok = await salvarAval(FICHA.l, { s: FICHA_S, obs: $("fObs").value.trim(), nome: $("fNome").value.trim(), cnpj: $("fCnpj").value.replace(/\D/g, "") });
    if (ok) $("dlgFicha").close();
    else $("fMsg").textContent = "Não gravou: veja o aviso no topo.";
    return;
  }
  if (t.closest("[data-fecha]") || t.tagName === "DIALOG") { const d = t.closest("dialog"); if (d) d.close(); }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.rq != null) { const i = +t.dataset.rq; RS_UI[RS[i].v.id].q = t.value.trim(); drawView(i); }
  if (t.dataset.cq != null) { const i = +t.dataset.cq; CAD_UI[CS[i].c.id].q = t.value.trim(); drawCadView(i); }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "fCid") { F.cid = t.value; redesenha(); }
  if (t.id === "fCart") { F.cart = t.value; redesenha(); }
  if (t.dataset.rcid != null) { const i = +t.dataset.rcid; RS_UI[RS[i].v.id].cid = t.value; drawView(i); }
});

/* ---------------- pasta, cache e leitura ---------------- */
const pasta = window.criaPastaConectada ? criaPastaConectada({ escopo: ESCOPO, extensoes: [".csv", ".txt", ".xlsx", ".json"] }) : null;
function aviso(t, erro) { const el = $("paviso"); el.textContent = t || ""; el.classList.toggle("erro", !!erro); if (erro) $("btnClassico").hidden = false; }
function barra(f) { const b = $("pbar"); if (f == null) { b.hidden = true; return; } b.hidden = false; b.firstElementChild.style.width = Math.round(f * 100) + "%"; }
if (pasta) { pasta.aoAvisar = aviso; if (!pasta.suportado) $("btnClassico").hidden = false; }
const CACHE_DB = ESCOPO + ":cache";
function cacheDb() { return new Promise((ok, f) => { const q = indexedDB.open(CACHE_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore("c"); q.onsuccess = () => ok(q.result); q.onerror = () => f(q.error); }); }
async function cacheLer(k) { try { const d = await cacheDb(); return await new Promise((ok) => { const q = d.transaction("c").objectStore("c").get("ultimo"); q.onsuccess = () => { d.close(); ok(q.result && q.result.k === k ? q.result.v : null); }; q.onerror = () => { d.close(); ok(null); }; }); } catch (e) { return null; } }
async function cacheGravar(k, v) { try { const d = await cacheDb(); d.transaction("c", "readwrite").objectStore("c").put({ k, v }, "ultimo"); } catch (e) { /* sem cache */ } }
async function arquivoAtual(it) {
  if (it.handle && it.handle.getFile) { for (let i = 0; i < 3; i++) { try { return await it.handle.getFile(); } catch (e) { await new Promise((r) => setTimeout(r, 800 * (i + 1))); } }
    aviso('Baixando "' + it.nome + '" do OneDrive...'); return new Blob([await pasta.lerConteudo(it)]); }
  return it.arquivo;
}
async function lerAjustes(r) {
  const its = r.arquivos.filter((a) => Motor.ehAjustes(a.nome)).sort((a, b) => (a.nome.toLowerCase() === AJ_PADRAO.toLowerCase() ? -1 : 0) - (b.nome.toLowerCase() === AJ_PADRAO.toLowerCase() ? -1 : 0));
  AJ_LOCAL = r.gravavel === false;
  AJ = { versao: 1, lig: {} }; AJ_CAM = AJ_PADRAO;
  // grava sempre em "Registros JSON"; um arquivo achado em outra subpasta (ex.: ANL_CONDOMINOS) é lido e levado para lá na próxima gravação
  if (its[0]) {
    try { const t = new TextDecoder("utf-8").decode(await pasta.lerConteudo(its[0])); if (t.trim()) AJ = JSON.parse(t); AJ.lig = AJ.lig || {}; }
    catch (e) { aviso('Não consegui ler "' + its[0].nome + '": as avaliações não aparecem. ' + (e.message || e), true); }
  }
  AJ_MIGRA = !!its[0] && its[0].nome.toLowerCase() !== AJ_PADRAO.toLowerCase();
  if (AJ_LOCAL) { try { const loc = JSON.parse(lsGet("ajustes") || "null"); if (loc && loc.lig) Object.assign(AJ.lig, loc.lig); } catch (e) { /* nada */ } }
}
async function processa(r) {
  PASTA_R = r;
  aviso('Lendo os arquivos da pasta "' + r.pasta + '"...');
  try {
    const cands = r.arquivos.filter(Motor.candidato);
    for (const it of cands) { const f = await arquivoAtual(it); it.arquivo = f; if (f && f.size != null) { it.tamanho = f.size; if (f.lastModified) it.modificado = new Date(f.lastModified); } }
    if (!cands.some((it) => Motor.ehBdXlsx(it.nome))) throw new Error("não encontrei a base de matrículas (arquivo Base_Mat...xlsx ou pasta com \"Matrículas\" no nome). Conecte a pasta HOST_BASES.");
    const chave = await Motor.assinatura(cands);
    let res = await cacheLer(chave);
    if (res) aviso("Usando os dados já calculados hoje (as bases não mudaram).");
    else {
      const t0 = Date.now();
      res = await Motor.montar(cands, (t, fr) => { aviso(t + " " + Math.round(fr * 100) + "%"); barra(fr); });
      console.info("Bases lidas em", (Date.now() - t0) / 1000, "s");
      cacheGravar(chave, res);
    }
    await lerAjustes(r); await lerTratativas(r);
    R = res;
    Motor.janela(R, R.per.todos.length - 1); R.L.forEach((x) => { x.dvH = x.dv; }); // débito de hoje, usado no Cadastro
    const fimSalvo = R.per.todos.indexOf(lsGet("fim") || "");
    $("vazio").hidden = true; $("painel").hidden = false; $("abas").hidden = false;
    P = Object.assign({}, R.per, Motor.janela(R, R.per.todos.length - 1));
    rodape(); avisoAtual(); aplicaJanela(fimSalvo >= 0 ? fimSalvo : R.per.todos.length - 1);
    barra(null);
    $("pstat").classList.add("on");
    $("ptxt").textContent = 'Pasta "' + r.pasta + '"' + (r.gravavel === false ? " (modo alternativo: avaliações e tratativas ficam só neste navegador)" : " · avaliações em " + destino(AJ_CAM.split("/").slice(0, -1).join("/") || ".") + " · tratativas em " + destino(TR_CAM)) + " · " + P.fontes.length + " bases";
    $("btnAtualiza").hidden = !(pasta && pasta.relistar);
    const avs = [];
    if (!P.meses.length) avs.push("Sem arrecadação na pasta: radar e recuperação ficam ocultos.");
    if (P.sdcMotivo) avs.push("Saldo de contas não usado (" + P.sdcMotivo + ").");
    if (r.gravavel !== false && !/^host_bases$/i.test(String(r.pasta).trim())) avs.push('A pasta conectada é "' + r.pasta + '", não a HOST_BASES: avaliações e tratativas vão para "' + destino("Registros JSON") + '". Para gravar em HOST_BASES\\Registros JSON, conecte a pasta HOST_BASES.');
    if (P.bd.semDoc) avs.push("A Base_Mat não tem a coluna VALIDA_DOC: ninguém conta como CNPJ válido.");
    aviso(avs.join(" "), avs.length > 0 && !P.meses.length);
  } catch (e) {
    console.error(e); barra(null);
    aviso("Não foi possível ler os dados da pasta: " + (e && e.message || e), true);
  }
}
if (pasta) {
  const conectar = async () => { const r = await pasta.escolher(); if (r) processa(r); };
  $("btnPasta").addEventListener("click", conectar); $("btnPasta2").addEventListener("click", conectar);
  $("btnClassico").addEventListener("click", async () => { const r = await pasta.escolherClassico(); if (r) processa(r); });
  $("btnAtualiza").addEventListener("click", async () => { const r = await pasta.relistar(); if (r) processa(r); });
  pasta.reconectarAoAbrir(processa, "#btnPasta, #btnPasta2");
}
document.addEventListener("visibilitychange", async () => { if (document.visibilityState === "visible" && R && await relerTrat()) redesenha(); });
window.__painel = { processa }; // usado nos testes
})();
