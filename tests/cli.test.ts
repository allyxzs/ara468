// cli.test.ts — comandos da CLI via processo filho.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(RAIZ, "bin", "ara468");

function rodar(...args: string[]) {
  return spawnSync(BIN, args, { cwd: RAIZ, encoding: "utf-8" });
}

test("demo sai 0 e mostra as âncoras", () => {
  const r = rodar("demo");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /13 tipos, 47 campos/);
  assert.match(r.stdout, /Achados: 20 \(alto 5, médio 11, baixo 4\) — nota 12\/100/);
  assert.match(r.stdout, /Profundidade máxima 10/);
});

test("demo --json traz o resumo", () => {
  const r = rodar("demo", "--json");
  assert.equal(r.status, 0);
  const dados = JSON.parse(r.stdout);
  assert.equal(dados.resumo.nota, 12);
  assert.equal(dados.resumo.complexidadeMaxima, 2524);
});

test("help e --help explicam o uso", () => {
  for (const arg of ["help", "--help"]) {
    const r = rodar(arg);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Pergunte só o que vai usar/);
    assert.match(r.stdout, /scan <pasta>/);
  }
});

test("--version", () => {
  const r = rodar("--version");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /ara468-consulta 1\.0\.0/);
});

test("scan do exemplo sai 1 por achado alto", () => {
  const r = rodar("scan", "exemplo");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /nota 12\/100/);
});

test("scan sem pasta e comando desconhecido saem 2", () => {
  assert.equal(rodar("scan").status, 2);
  assert.equal(rodar("voar").status, 2);
  assert.equal(rodar("scan", "nao-existe-468").status, 2);
});

test("grafico imprime o SVG do labirinto", () => {
  const saida = execFileSync(BIN, ["grafico"], { cwd: RAIZ, encoding: "utf-8" });
  assert.match(saida, /<svg /);
  assert.match(saida, /ARA 468 · Consulta/);
  assert.ok(saida.endsWith("\n"));
});
