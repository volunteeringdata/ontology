// SPDX-License-Identifier: MIT OR OGL-UK-3.0
// SPDX-FileCopyrightText: 2026 Crown copyright

// Runs every test in the test manifest, written with the W3C SHACL test suite vocabulary: validates each data graph against its shapes graph
// and checks the validation report against the result the test expects.
//
// Usage, from the repository root: node .github/scripts/test.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { Parser, DataFactory } from "n3";
import datasetFactory from "@rdfjs/dataset";
import SHACLValidator from "rdf-validate-shacl";
const root = "src";
const quads = execFileSync("git", ["ls-files", root], { encoding: "utf8" }).trim().split("\n").filter(f => f.endsWith(".trig"))
  .flatMap(f => new Parser({ format: "TriG" }).parse(readFileSync(f, "utf8")));
const graph = name => datasetFactory.dataset(quads.filter(q => q.graph.value === name).map(q => DataFactory.quad(q.subject, q.predicate, q.object)));
const MF = "http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#", SHT = "http://www.w3.org/ns/shacl-test#", SH = "http://www.w3.org/ns/shacl#", RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#", RDFS = "http://www.w3.org/2000/01/rdf-schema#";
const one = (s, p) => quads.find(q => q.subject.equals(s) && q.predicate.value === p)?.object;
const all = (s, p) => quads.filter(q => q.subject.equals(s) && q.predicate.value === p).map(q => q.object);
const list = n => { const out = []; while (n && n.value !== RDF + "nil") { out.push(one(n, RDF + "first")); n = one(n, RDF + "rest"); } return out; };
const manifest = quads.find(q => q.predicate.value === RDF + "type" && q.object.value === MF + "Manifest").subject;
const str = t => t ? (t.termType === "Literal" ? JSON.stringify(t.value) + (t.language ? "@" + t.language : "") : t.value) : "-";
let failed = 0;
for (const test of list(one(manifest, MF + "entries"))) {
  const v = one(test, MF + "action"), expected = one(test, MF + "result");
  const data = graph(one(v, SHT + "dataGraph").value), shapes = graph(one(v, SHT + "shapesGraph").value);
  const report = await new SHACLValidator(shapes).validate(data);
  const want = all(expected, SH + "result").map(r => ["focusNode", "resultPath", "value", "resultSeverity", "sourceConstraintComponent", "sourceShape"].map(k => one(r, SH + k)));
  const got = report.results.map(r => [r.focusNode, r.path, r.value, r.severity, r.sourceConstraintComponent, r.sourceShape]);
  const match = (w, g) => w.every((t, i) => !t || (g[i] && t.equals(g[i])));
  const ok = String(report.conforms) === one(expected, SH + "conforms").value && want.length === got.length && want.every(w => got.some(g => match(w, g)));
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${one(test, RDFS + "label").value} (${data.size} triples)`);
  if (!ok) got.forEach(g => console.log("   got:", g.map(str).join(" | ")));
}
process.exit(failed ? 1 : 0);
