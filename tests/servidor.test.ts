// servidor.test.ts — API JSON em 127.0.0.1, porta efêmera.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { criarServidor } from "../src/servidor.ts";

let servidor: Server;
let base: string;

before(async () => {
  servidor = criarServidor();
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const porta = (servidor.address() as AddressInfo).port;
  base = `http://127.0.0.1:${porta}`;
});

after(async () => {
  await new Promise<void>((resolve) => servidor.close(() => resolve()));
});

test("GET / serve o labirinto sem CDN", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /labirinto de cerca viva/);
  assert.match(html, /id="labirinto"/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1)/);
});

test("GET /api/saude", async () => {
  const r = await fetch(`${base}/api/saude`);
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.equal(dados.ok, true);
  assert.equal(dados.agente, "ara468-consulta");
});

test("GET /api/demo traz as âncoras", async () => {
  const r = await fetch(`${base}/api/demo`);
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.equal(dados.resumo.nota, 12);
  assert.equal(dados.resumo.achados, 20);
  assert.equal(dados.resumo.profundidadeMaxima, 10);
});

test("POST /api/scan audita trecho colado", async () => {
  const r = await fetch(`${base}/api/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      arquivos: [
        {
          caminho: "colado.graphql",
          conteudo: '"Raiz." type Query { "Tudo." itens: [Item!]! }\n"Item." type Item { "Id." id: ID! }',
        },
      ],
    }),
  });
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.equal(dados.achados[0].regra, "lista-sem-paginacao");
});

test("POST /api/scan inválido é 400", async () => {
  const semArquivos = await fetch(`${base}/api/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(semArquivos.status, 400);
  const jsonQuebrado = await fetch(`${base}/api/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{ops",
  });
  assert.equal(jsonQuebrado.status, 400);
  const extensaoRuim = await fetch(`${base}/api/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arquivos: [{ caminho: "foto.png", conteudo: "x" }] }),
  });
  assert.equal(extensaoRuim.status, 400);
});

test("rota desconhecida é 404 e método errado é 405", async () => {
  assert.equal((await fetch(`${base}/nada`)).status, 404);
  assert.equal((await fetch(`${base}/api/demo`, { method: "POST" })).status, 405);
  assert.equal((await fetch(`${base}/api/scan`)).status, 405);
  assert.equal((await fetch(`${base}/`, { method: "DELETE" })).status, 405);
});
