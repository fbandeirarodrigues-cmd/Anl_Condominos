// Compara a classificação de assets/js/classificacao.js com a de um estudo já feito.
// Uso: node tests/validar-classificacao.js /caminho/estudo.json
// estudo.json (fora do repositório): [{NUM_LIGACAO, NOM_CLIENTE, CATEGORIA, Eco_total, VALIDA_DOC, esp, mot}]
//   esp = "ALTA" | "MÉDIA" | "BAIXA" | "FORA"
"use strict";
const fs = require("fs");
const C = require("../assets/js/classificacao.js");

const arq = process.argv[2];
if (!arq) { console.error("Informe o JSON do estudo."); process.exit(1); }
const linhas = JSON.parse(fs.readFileSync(arq, "utf8"));

let ok = 0;
const difs = {};
for (const l of linhas) {
  const r = C.classificar({ nome: l.NOM_CLIENTE, categoria: l.CATEGORIA, eco: l.Eco_total, doc: l.VALIDA_DOC });
  const obtido = r.dentro ? r.prob + " · " + r.motivo : "FORA";
  const esperado = l.esp === "FORA" ? "FORA" : l.esp + " · " + l.mot;
  if (obtido === esperado) { ok++; continue; }
  const k = esperado + "  →  " + obtido;
  (difs[k] = difs[k] || []).push(l.NOM_CLIENTE);
}
console.log(`Iguais: ${ok} de ${linhas.length}`);
for (const [k, v] of Object.entries(difs).sort((a, b) => b[1].length - a[1].length))
  console.log(`\n${v.length}× ${k}\n   ${[...new Set(v)].slice(0, 12).join(" | ")}`);
