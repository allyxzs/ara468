// analisador.test.ts — parser SDL, regras e âncoras da demo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analisarArquivos } from "../src/analisador.ts";
import { FONTES_EXEMPLO } from "../src/exemplo.ts";
import { gerarGrafico } from "../src/grafico.ts";

function regras(fontes: { caminho: string; conteudo: string }[]): string[] {
  return analisarArquivos(fontes).achados.map((a) => a.regra);
}

function sdl(conteudo: string) {
  return [{ caminho: "schema.graphql", conteudo }];
}

test("demo: valores-âncora da loja de exemplo", () => {
  const rel = analisarArquivos(FONTES_EXEMPLO);
  assert.deepEqual(rel.resumo, {
    arquivos: 3,
    tipos: 13,
    campos: 47,
    argumentos: 11,
    diretivas: 1,
    operacoes: 6,
    fragmentos: 3,
    achados: 20,
    altos: 5,
    medios: 11,
    baixos: 4,
    nota: 12,
    profundidadeMaxima: 10,
    complexidadeMaxima: 2524,
  });
});

test("demo: achados por regra", () => {
  const rel = analisarArquivos(FONTES_EXEMPLO);
  const por: Record<string, number> = {};
  for (const a of rel.achados) por[a.regra] = (por[a.regra] ?? 0) + 1;
  assert.deepEqual(por, {
    "campo-inexistente": 1,
    "deprecado-consultado": 1,
    "fragmento-ciclico": 1,
    "n-mais-um": 1,
    "query-profunda": 1,
    "deprecado-sem-motivo": 1,
    "lista-sem-paginacao": 6,
    "mutation-sem-input": 2,
    "nullable-obrigatorio": 1,
    "query-complexa": 1,
    "fragmento-nao-usado": 1,
    "sem-descricao": 3,
  });
});

test("demo: operações medidas", () => {
  const rel = analisarArquivos(FONTES_EXEMPLO);
  const porNome = new Map(rel.operacoes.map((o) => [o.nome, o]));
  assert.equal(porNome.get("Vitrine")?.complexidade, 41);
  assert.equal(porNome.get("PedidoCompleto")?.profundidade, 10);
  assert.equal(porNome.get("PedidoCompleto")?.complexidade, 2524);
  assert.equal(porNome.get("AjustePreco")?.especie, "mutation");
});

test("exemplo em disco reproduz as âncoras da demo", () => {
  const fontes = ["schema.graphql", "operacoes.graphql", "resolvers.ts"].map((nome) => ({
    caminho: `exemplo/${nome}`,
    conteudo: readFileSync(new URL(`../exemplo/${nome}`, import.meta.url), "utf-8"),
  }));
  assert.deepEqual(
    analisarArquivos(fontes).resumo,
    analisarArquivos(FONTES_EXEMPLO).resumo,
  );
});

test("parser: descrições, bloco, implements, union, enum, diretiva e extensão", () => {
  const rel = analisarArquivos(
    sdl(`
      """Raiz de leitura."""
      type Query { "Um nó." no: Node }
      "Algo com id."
      interface Node { "Identificador." id: ID! }
      "Um produto."
      type Produto implements Node { "Identificador." id: ID! }
      extend type Produto { "Apelido." apelido: String }
      "Resultado de busca."
      union Resultado = Produto
      "Cores."
      enum Cor { "Vermelho." VERMELHO }
      "Carimbo de tempo."
      scalar Momento
      "Marca de cache."
      directive @cache(ttl: Int = 60) on FIELD_DEFINITION
    `),
  );
  assert.equal(rel.resumo.tipos, 6);
  assert.equal(rel.resumo.diretivas, 1);
  const produto = rel.tipos.find((t) => t.nome === "Produto");
  assert.deepEqual(produto?.campos.map((c) => c.nome), ["id", "apelido"]);
  assert.equal(rel.resumo.achados, 0);
});

test("lista de escalar não pede paginação; lista paginada também não", () => {
  const achados = regras(
    sdl(`
      "Raiz." type Query {
        "Etiquetas." tags: [String!]!
        "Itens paginados." itens(first: Int, after: String): [Item!]!
      }
      "Um item." type Item { "Id." id: ID! }
    `),
  );
  assert.deepEqual(achados, []);
});

test("lista de tipo composto sem paginação é apontada", () => {
  const achados = regras(
    sdl(`
      "Raiz." type Query { "Tudo." itens: [Item!]! }
      "Um item." type Item { "Id." id: ID! }
    `),
  );
  assert.deepEqual(achados, ["lista-sem-paginacao"]);
});

test("deprecado com motivo não acusa sem-motivo; sem motivo acusa", () => {
  const comMotivo = regras(
    sdl(`
      "Raiz." type Query { "Velho." velho: String @deprecated(reason: "Use novo") }
    `),
  );
  assert.deepEqual(comMotivo, []);
  const semMotivo = regras(
    sdl(`
      "Raiz." type Query { "Velho." velho: String @deprecated }
    `),
  );
  assert.deepEqual(semMotivo, ["deprecado-sem-motivo"]);
});

test("mutation com Input passa; com argumentos soltos acusa", () => {
  const ok = regras(
    sdl(`
      "Raiz." type Query { "Oi." oi: String }
      "Escritas." type Mutation { "Cria." criar(input: CriarInput!): String }
      "Dados." input CriarInput { "Nome." nome: String! }
    `),
  );
  assert.deepEqual(ok, []);
  const solto = regras(
    sdl(`
      "Raiz." type Query { "Oi." oi: String }
      "Escritas." type Mutation { "Cria." criar(nome: String!): String }
    `),
  );
  assert.deepEqual(solto, ["mutation-sem-input"]);
});

test("nullable obrigatório: id nullable e descrição que diz obrigatório", () => {
  const achados = regras(
    sdl(`
      "Raiz." type Query { "Um." um: Coisa }
      "Uma coisa." type Coisa {
        "Identificador." id: ID
        "E-mail obrigatório." email: String
        "Apelido opcional." apelido: String
      }
    `),
  );
  assert.deepEqual(achados, ["nullable-obrigatorio", "nullable-obrigatorio"]);
});

test("campo inexistente e deprecado consultado na operação", () => {
  const achados = regras([
    {
      caminho: "schema.graphql",
      conteudo: `
        "Raiz." type Query { "Um." um: Coisa }
        "Uma coisa." type Coisa {
          "Id." id: ID!
          "Velho." velho: String @deprecated(reason: "Use id")
        }
      `,
    },
    {
      caminho: "ops.graphql",
      conteudo: `query Q { um { id velho sumiu } }`,
    },
  ]);
  assert.deepEqual(achados.sort(), ["campo-inexistente", "deprecado-consultado"]);
});

test("fragmento não usado, cíclico entre dois e inexistente", () => {
  const achados = regras([
    {
      caminho: "schema.graphql",
      conteudo: `
        "Raiz." type Query { "Um." um: Coisa }
        "Uma coisa." type Coisa { "Id." id: ID! "Filho." filho: Coisa }
      `,
    },
    {
      caminho: "ops.graphql",
      conteudo: `
        query Q { um { ...A ...Fantasma } }
        fragment A on Coisa { id filho { ...B } }
        fragment B on Coisa { id filho { ...A } }
        fragment Morto on Coisa { id }
      `,
    },
  ]);
  assert.deepEqual(achados.sort(), [
    "fragmento-ciclico",
    "fragmento-inexistente",
    "fragmento-nao-usado",
  ]);
});

test("profundidade e complexidade: lista multiplica os filhos por 10", () => {
  const rel = analisarArquivos([
    {
      caminho: "schema.graphql",
      conteudo: `
        "Raiz." type Query { "Itens." itens(first: Int): [Item!]! }
        "Um item." type Item { "Id." id: ID! "Nome." nome: String! }
      `,
    },
    { caminho: "ops.graphql", conteudo: `query Q { itens(first: 5) { id nome } }` },
  ]);
  assert.equal(rel.operacoes[0].profundidade, 2);
  assert.equal(rel.operacoes[0].complexidade, 21);
  assert.equal(rel.resumo.achados, 0);
});

test("query profunda acima do limite é apontada", () => {
  const rel = analisarArquivos([
    {
      caminho: "schema.graphql",
      conteudo: `
        "Raiz." type Query { "Nó." no: No }
        "Um nó." type No { "Id." id: ID! "Filho." filho: No }
      `,
    },
    {
      caminho: "ops.graphql",
      conteudo: `query Q { no { filho { filho { filho { filho { filho { filho { id } } } } } } } }`,
    },
  ]);
  assert.equal(rel.operacoes[0].profundidade, 8);
  assert.ok(rel.achados.some((a) => a.regra === "query-profunda"));
});

test("N+1: busca em map acusa; DataLoader não", () => {
  const comN1 = regras([
    {
      caminho: "resolvers.ts",
      conteudo: "const xs = ids.map(async (id) => db.item.findUnique({ where: { id } }));",
    },
  ]);
  assert.deepEqual(comN1, ["n-mais-um"]);
  const comLoader = regras([
    {
      caminho: "resolvers.ts",
      conteudo:
        "const loader = new DataLoader(async (ids) => db.item.findMany({ where: { id: { in: ids } } }));\n" +
        "const xs = ids.map((id) => loader.load(id));",
    },
  ]);
  assert.deepEqual(comLoader, []);
});

test("schema limpo e query curta tiram nota 100", () => {
  const rel = analisarArquivos([
    {
      caminho: "schema.graphql",
      conteudo: `
        "Raiz." type Query { "Saudação." oi(nome: String!): String! }
      `,
    },
    { caminho: "ops.graphql", conteudo: `query Q { oi(nome: "mundo") }` },
  ]);
  assert.equal(rel.resumo.nota, 100);
  assert.equal(rel.resumo.achados, 0);
});

test("grafico regenera byte a byte com newline final", () => {
  const esperado = readFileSync(new URL("../assets/grafico.svg", import.meta.url), "utf-8");
  assert.equal(gerarGrafico(), esperado);
  assert.ok(esperado.endsWith("\n"));
});
