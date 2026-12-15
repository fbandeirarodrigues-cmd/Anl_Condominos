/*
 * classificacao.js
 * Identifica potenciais condomínios na base de matrículas (Base_Mat) e dá a probabilidade ALTA / MÉDIA / BAIXA.
 * Regras em docs/REGRAS.md ("Critérios de classificação"). Funciona no navegador (window.Classificacao) e no Node.
 *
 * Uso:
 *   const r = Classificacao.classificar({ nome, categoria, eco, doc });
 *   // r = { dentro: true|false, prob: "ALTA"|"MÉDIA"|"BAIXA"|null, motivo, indicio: "SIM - forte"|"SIM - fraco"|"NÃO",
 *   //       fora: "Eco_total < 10" ... (só quando dentro = false) }
 *   doc = coluna VALIDA_DOC ("CNPJ Válido", "CPF Válido", "Doc. Inválido").
 */
(function (raiz, fabrica) {
  "use strict";
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.Classificacao = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---------- Normalização: maiúsculas, sem acento, pontuação vira espaço ----------
  function normaliza(s) {
    return " " + String(s == null ? "" : s)
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim()
      .replace(/\b(?:[A-Z] ){2,}[A-Z]\b/g, (m) => m.replace(/ /g, "")) // "C O H A B" -> "COHAB"
      .replace(/\bC0ND/g, "COND") + " "; // "C0NDOMINIO" digitado com zero
  }
  // termo em palavra inteira; "*" no fim de uma palavra = prefixo (CONDOMIN* pega CONDOMINIO, ASSOC* pega ASSOCIACAO)
  function regex(lista) {
    const partes = lista.map((t) => " " + t.split(/\s+/).map((w) => {
      const pref = w.endsWith("*");
      return normaliza(pref ? w.slice(0, -1) : w).trim() + (pref ? "[A-Z0-9]*" : "");
    }).join(" ") + " ");
    return new RegExp("(?=(" + partes.join("|") + "))");
  }

  // ---------- Termos ----------
  const TERMOS = {
    // indicam condomínio com segurança
    forte: [
      "CONDOMIN*", "CONDOMNIO*", "CONDMINIO*", "CODOM*", "CONDOM*", "COND", "CONDS",
      "EDIFICIO*", "EDIFICO*", "EDFICIO*", "EDIF", "EDF",
      "CONJUNTO RESIDENCIAL", "PARQUE RESIDENCIAL",
      "ASSOC* MORADORES", "ASSOC* DE MORADORES", "ASSOC* DOS MORADORES",
      "ASSOC* PROP*", "ASSOC* DE PROP*", "ASSOC* DOS PROP*", "ASSOC* MORADORES PROP*",
      "ASSOC* DE CONDOMINOS", "ASSOC* DOS CONDOMINOS", "PARQUE RES", "CONJ RES*",
      "CENTRO COMERCIAL", "CENTRO EMPRESARIAL", "CENTRO MEDICO",
      "SHOPPING", "BUSINESS", "MALL",
    ],
    // indicam, mas também aparecem em outros nomes
    fraco: [
      "RESIDENCIAL", "RESIDENCIAIS", "RESIDENCE", "VILLAGE", "VIVENDAS", "ED", "BLOCO", "BL", "TORRE",
      "CON", "COHAB", "CEHAB", "APTO", "APTOS", "APARTAMENTOS", "CONJUNTO HABITACIONAL", "EMPREENDIMENTO HABITACIONAL",
    ],
    // titular sem identificação: verificar em campo
    semTitular: [
      "LOTE NAO CADASTRADO", "AO CONSUMIDOR", "REALIZE O SEU CADASTRO", "REALIZE SEU CADASTRO",
      "NAO IDENTIFICADO", "PROCURAR A AGUAS DO RIO",
    ],
    // prédio novo que pode não ter passado ao condomínio
    construtora: [
      "CONSTRUTORA", "CONSTRUCAO", "CONSTRUCOES", "CONSTR", "ENGENHARIA", "INCORPORA*", "SPE", "EMPREENDIMENTOS IMOBILIARIOS",
    ],
    // nome de empresa (não condomínio)
    empresa: [
      "LTDA", "LTDA ME", "LIMITADA", "S A", "SA", "EIRELI", "ME", "EPP", "MEI", "CIA", "COMPANHIA",
      "HOTEL", "POUSADA", "MOTEL", "HOSTEL", "ESCOLA", "COLEGIO", "EXTERNATO", "CENTRO EDUCACIONAL", "CRECHE", "FACULDADE",
      "UNIVERSIDADE", "ENSINO", "CLINICA", "HOSPITAL", "CASA DE SAUDE", "LABORATORIO", "FARMACIA", "DROGARIA",
      "SUPERMERCADO*", "MERCADO", "PADARIA", "RESTAURANTE", "LOJA", "LOJAS", "COMERCIO", "INDUSTRIA", "DISTRIBUIDORA",
      "IMOVEIS", "IMOBILIARIA", "IMOB", "EMPREENDIMENTOS", "EMP", "PARTICIPACOES", "ADMINISTRACAO",
      "ADMINISTRADORA", "SERVICOS", "SERVICES", "SOCIEDADE", "SOC", "INSTITUICAO", "INSTITUTO", "FUNDACAO", "IGREJA",
      "EMPRESA", "CONST", "INCORP", "MARMORARIA", "TECIDOS", "AUTO", "POSTO", "BANCO", "ACADEMIA",
      "COMANDO", "EXERCITO", "MARINHA", "PREFEITURA", "SECRETARIA", "ABRIGO",
    ],
  };
  const RX = Object.fromEntries(Object.entries(TERMOS).map(([k, v]) => [k, regex(v)]));
  const tem = (n, k) => RX[k].test(n);

  const MOTIVOS = {
    forteCnpj: "Nome indica condomínio + CNPJ válido",
    forteSemCnpj: "Nome indica condomínio (sem CNPJ válido)",
    cnpjFraco: "CNPJ válido + nome com termo indicativo",
    cnpjSo: "CNPJ válido (nome não indica)",
    semTitular: "Titular não identificado (ex.: LOTE NAO CADASTRADO) — verificar em campo",
    construtora: "Construtora/incorporadora — pode ser empreendimento ainda não passado ao condomínio",
    cnpjEmpresa: "CNPJ válido, mas nome parece empresa — conferir",
    fraco: "Nome com termo indicativo fraco (residencial, ed., bloco, COHAB…)",
    pf: "Pessoa física/sem indício no nome — só atende categoria e economias",
    empresa: "Nome de empresa, sem CNPJ válido",
  };

  const ECO_MIN = 10;
  const CATEGORIAS = ["RESIDENCIAL", "COMERCIAL"];

  // indício no nome, independente do filtro (usado também em "nome de condomínio fora do critério")
  function indicio(nome) {
    const n = normaliza(nome);
    return tem(n, "forte") ? "SIM - forte" : tem(n, "fraco") ? "SIM - fraco" : "NÃO";
  }

  function classificar(o) {
    const n = normaliza(o.nome);
    const cat = normaliza(o.categoria).trim();
    const eco = Number(o.eco) || 0;
    const cnpj = /CNPJ/i.test(o.doc || "") && !/INV/i.test(o.doc || "");
    const ind = tem(n, "forte") ? "SIM - forte" : tem(n, "fraco") ? "SIM - fraco" : "NÃO";

    const foraMot = [];
    if (!CATEGORIAS.includes(cat)) foraMot.push("Categoria " + (cat || "vazia"));
    if (eco < ECO_MIN) foraMot.push("Eco_total < " + ECO_MIN);
    if (foraMot.length) return { dentro: false, prob: null, motivo: null, indicio: ind, fora: foraMot.join("; ") };

    const r = (prob, m) => ({ dentro: true, prob, motivo: MOTIVOS[m], chave: m, indicio: ind });
    if (tem(n, "semTitular")) return r("MÉDIA", "semTitular");
    if (ind === "SIM - forte") return r("ALTA", cnpj ? "forteCnpj" : "forteSemCnpj");
    if (tem(n, "construtora")) return r("MÉDIA", "construtora");
    const emp = tem(n, "empresa");
    if (cnpj) {
      if (emp) return r("MÉDIA", "cnpjEmpresa");
      return r("ALTA", ind === "SIM - fraco" ? "cnpjFraco" : "cnpjSo");
    }
    if (ind === "SIM - fraco") return r("MÉDIA", "fraco");
    if (emp) return r("BAIXA", "empresa");
    return r("BAIXA", "pf");
  }

  return { classificar, indicio, normaliza, TERMOS, MOTIVOS, ECO_MIN, CATEGORIAS };
});
