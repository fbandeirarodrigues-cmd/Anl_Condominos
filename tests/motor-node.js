// Roda o motor sobre uma pasta (como a pasta conectada) e mostra o resumo.
// Uso: node tests/motor-node.js /caminho/HOST_BASES [AAAA-MM-DD]
"use strict";
const fs = require("fs"), path = require("path");
globalThis.Classificacao = require("../assets/js/classificacao.js");
require("../assets/js/bases-excel.js");
require("../assets/js/motor.js");

const raiz = process.argv[2], hoje = process.argv[3] ? new Date(process.argv[3] + "T12:00:00") : new Date();
if (!raiz) { console.error("Informe a pasta."); process.exit(1); }
const arquivos = [];
(function anda(d, rel) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(d, e.name), r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) anda(p, r);
    else { const st = fs.statSync(p); arquivos.push({ nome: r, arquivo: new Blob([fs.readFileSync(p)]), tamanho: st.size, modificado: st.mtime }); }
  }
})(raiz, "");

(async () => {
  const t0 = Date.now();
  const r = await Motor.montar(arquivos.filter(Motor.candidato), null, { hoje });
  const L = r.L;
  console.log("Lido em", (Date.now() - t0) / 1000, "s ·", r.per.fontes.join(", "));
  console.log("Meses na pasta:", r.per.todos.join(", "), "· ciclos", r.per.ciclos.join(", "), "· podem ser o mês atual:", Motor.atuaisPossiveis(r.per).map((i) => r.per.todos[i]).join(", "));
  console.log("Base_Mat:", r.per.bd);
  const cnt = (A, k) => A.reduce((o, x) => ((o[k(x)] = (o[k(x)] || 0) + 1), o), {});
  const U = L.filter((x) => x.p), F = L.filter((x) => !x.p);
  console.log("Universo:", U.length, cnt(U, (x) => x.p), "· fora do critério com nome de condomínio:", F.length);
  for (const fi of Motor.atuaisPossiveis(r.per).reverse()) {
    const j = Motor.janela(r, fi);
    const pad = (x) => j.abrev.map((m, i) => (x.pm & (1 << i) ? "✔" : "✘")).join("");
    const comDeb = U.filter((x) => x.dv > 0);
    console.log("\nJanela", j.nomes.join(" → "), "· faturas", j.refs.join(", "), "· posição", j.pos, "· corte", j.corte, "· SDC", j.temSdc, "· passado", j.passado, "· faltam", j.faltamFat.join(","));
    console.log("  Padrões (com débito vencido):", JSON.stringify(cnt(comDeb, pad)));
    console.log("  Débito vencido total: R$", Math.round(U.reduce((a, x) => a + x.dv, 0)).toLocaleString("pt-BR"));
  }
})().catch((e) => { console.error(e); process.exit(1); });
