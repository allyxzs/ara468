# ARA 468 · Consulta

![Demonstração do ARA 468 Consulta: o fio vermelho atravessa o labirinto de cerca viva](assets/demo.gif)

![Logo do ARA 468 Consulta](assets/logo.svg)

**Pergunte só o que vai usar.**

O Consulta é um auditor local de GraphQL: ele lê o seu schema SDL
(`.graphql`/`.gql`), os documentos de operação e os resolvers que já
estão na sua máquina, inventaria tipos, campos, argumentos, diretivas,
operações e fragmentos, e aponta o que costuma virar problema em
produção — lista sem paginação, campo deprecado ainda consultado,
fragmento cíclico, query profunda demais e o clássico N+1 escondido
num `map`.

Nada sai da máquina: sem rede, sem conta, sem enviar o schema para
serviço nenhum. O código auditado nunca é executado — só lido como
texto. Faz parte da família ARA 4xx, ferramentas de dev locais e
privadas, cada número um agente especialista que roda na sua máquina.

![Print do labirinto de cerca viva com os valores da demo](assets/print.png)

![Gráfico de achados por severidade](assets/grafico.svg)

## A loja de exemplo (demo)

A demo audita uma loja fictícia embutida (a mesma da pasta
[`exemplo/`](exemplo/)): um schema com lista sem paginação, deprecado
ainda consultado, fragmento cíclico, query profunda e um resolver com
busca dentro de `map`. Valores reais da saída:

- Inventário: **13 tipos, 47 campos, 11 argumentos, 1 diretiva,
  6 operações, 3 fragmentos** em 3 arquivos.
- **20 achados** — alto 5, médio 11, baixo 4 — **nota 12/100**.
- Profundidade máxima **10** (limite 7) e complexidade máxima
  **2524** (limite 100), ambas da operação `PedidoCompleto`, que
  desce por pedidos → itens → produto → categoria → categoria pai…
- `query Vitrine` tem complexidade 41: a lista `produtos` multiplica
  os 4 campos filhos por 10.

Os cinco achados altos da demo:

| Regra | Onde | O que é |
| --- | --- | --- |
| `campo-inexistente` | `exemplo/operacoes.graphql:54` | `CampoErrado` pede `Produto.descontoMagico`, que o schema não tem |
| `deprecado-consultado` | `exemplo/operacoes.graphql:6` | `Vitrine` ainda consulta `Produto.precoAntigo`, já `@deprecated` |
| `fragmento-ciclico` | `exemplo/operacoes.graphql:76` | `CategoriaArvore → CategoriaArvore`: o fio volta para a mesma clareira |
| `n-mais-um` | `exemplo/resolvers.ts:7` | `findUnique` dentro de `map` (loop na linha 6): uma ida ao banco por item |
| `query-profunda` | `exemplo/operacoes.graphql:10` | `PedidoCompleto` com profundidade 10 |

E entre os médios: 6 listas sem paginação (`Query.produtos`,
`Query.pedidosDoCliente`, `Produto.avaliacoes`, `Cliente.pedidos`,
`Pedido.itens`, `Categoria.produtos`), 2 mutations sem tipo Input
(`atualizarPreco`, `cancelarPedido`), `Produto.precoAntigo`
deprecado sem motivo, `Cliente.email` nullable apesar de a descrição
dizer "obrigatório" e a complexidade 2524 da `PedidoCompleto`.

## O que ele detecta

| Regra | Severidade | O que procura |
| --- | --- | --- |
| `lista-sem-paginacao` | médio | campo que devolve lista de tipo composto sem `first`/`after`/`limit` (também aceita `last`/`before`/`offset`) |
| `deprecado-sem-motivo` | médio | `@deprecated` sem `reason` em campo ou valor de enum |
| `deprecado-consultado` | alto | operação que ainda pede um campo `@deprecated` |
| `sem-descricao` | baixo | tipo ou campo sem descrição no schema |
| `mutation-sem-input` | médio | mutation com argumentos soltos, sem um tipo `*Input` |
| `nullable-obrigatorio` | médio | campo chamado `id`, ou cuja descrição diz "obrigatório", mas nullable (convenção declarada do Consulta) |
| `campo-inexistente` | alto | operação pedindo campo que o tipo pai não tem |
| `fragmento-nao-usado` | baixo | fragmento que nenhuma operação alcança |
| `fragmento-ciclico` | alto | ciclo de spreads entre fragmentos |
| `fragmento-inexistente` | alto | spread de fragmento que não existe |
| `query-profunda` | alto | profundidade da operação acima de 7 (fragmentos expandidos, com guarda de ciclo) |
| `query-complexa` | médio | complexidade estimada acima de 100; cada campo custa 1 e lista multiplica os filhos por 10 |
| `n-mais-um` | alto | sinal textual de busca (`findUnique`, `query(`, `fetch(`, `prisma.`, `db.`…) dentro de `map`/`forEach`/`for`/`while` em resolver local; DataLoader/`loadMany` não acusa |

A nota começa em 100 e perde 8 por achado alto, 4 por médio e 1 por
baixo, com piso em 0.

## Como rodar

Requer Node 22 ou mais novo (o TypeScript roda com o type stripping
nativo do Node; zero dependências, sem etapa de build).

```sh
./bin/ara468 demo            # audita a loja de exemplo embutida
./bin/ara468 scan .          # audita a pasta atual (recursivo)
./bin/ara468 scan exemplo    # audita a pasta exemplo/ (sai com código 1)
./bin/ara468 scan . --json   # relatório completo em JSON
./bin/ara468 serve           # labirinto web em http://127.0.0.1:4680/
./bin/ara468 grafico         # imprime assets/grafico.svg
./bin/ara468 help            # ajuda
```

O `scan` lê `.graphql`/`.gql` como schema e operações, e
`.ts`/`.tsx`/`.js`/`.jsx`/`.py`/`.go`/`.rb`/`.java` como resolvers
(só para o sinal de N+1). Ele ignora `node_modules`, `.git`, `dist`,
`build` e afins, e sai com código **1** quando há achado de
severidade alta — pronto para travar um CI local, se você quiser.

## O labirinto web

`./bin/ara468 serve` sobe a interface em `127.0.0.1:4680`, só nesta
máquina: um labirinto de cerca viva visto de cima, com sebes verdes,
caminhos de cascalho, placas de madeira nas encruzilhadas e céu de
fim de tarde. Cada tipo do schema é uma clareira com fonte; o selo
vermelho conta os achados que moram ali. O fio vermelho de lã se
desenha animado pelas clareiras — quanto mais profunda a query mais
longa, mais tempo o fio leva. Clique numa clareira para filtrar os
achados daquele tipo, filtre por severidade nos botões de madeira ou
cole um schema/query na caixa para auditar na hora. Sem CDN e sem
fontes externas: a página funciona 100% offline.

API JSON (tudo em `127.0.0.1`):

| Rota | Método | Resposta |
| --- | --- | --- |
| `/` | GET | a página do labirinto |
| `/api/saude` | GET | `{ "ok": true, "agente": "ara468-consulta", "porta": 4680 }` |
| `/api/demo` | GET | relatório completo da loja de exemplo |
| `/api/scan` | POST | audita `{ "arquivos": [{ "caminho": "schema.graphql", "conteudo": "…" }] }` |

Pedido inválido responde 400, rota desconhecida 404 e método errado
405, sempre em JSON com a chave `erro`.

## Testes

```sh
make test    # node --test tests/*.test.ts (30 testes)
make check   # testes + gráfico byte a byte + demo
make demo
make serve
make assets  # regenera demo.gif/print.png via PIL (tools/gerar_assets.py)
```

Os testes cobrem o parser SDL (descrições e bloco de descrição,
`implements`, union, enum, scalar, diretiva, extensão de tipo), cada
regra com caso positivo e negativo, profundidade/complexidade, o
sinal de N+1 (e o DataLoader que não acusa), as âncoras da demo, a
CLI via processo filho, a API 200/400/404/405 e o `grafico.svg`
regenerando byte a byte.

## Estrutura

```
bin/ara468              lançador executável (sh → node src/main.ts)
src/analisador.ts       parser SDL + regras + N+1 textual
src/exemplo.ts          loja de exemplo embutida (demo determinística)
src/grafico.ts          SVG determinístico do labirinto
src/pagina.ts           página do labirinto (offline, sem CDN)
src/servidor.ts         HTTP local + API JSON
src/main.ts             CLI demo/scan/serve/grafico/help
exemplo/                schema, operações e resolver da loja
tests/                  analisador, CLI e servidor (node:test)
tools/gerar_assets.py   demo.gif/print.png via PIL, valores da demo
assets/                 logo.svg, grafico.svg, demo.gif, print.png
```

## Limitações honestas

- O parser SDL é próprio e textual: ele entende o SDL comum
  (tipos, interfaces, inputs, enums, unions, scalars, diretivas,
  extensões, operações, fragmentos, aliases, variáveis e valores),
  mas não é um validador GraphQL completo como o `graphql-js` ou o
  `buf` do mundo Protobuf. Schema exótico pode ser lido de forma
  aproximada; na dúvida, confira o inventário no relatório.
- Complexidade é uma estimativa declarada (campo = 1, lista
  multiplica os filhos por 10), não a conta do seu servidor. Ela
  serve para comparar queries entre si e flagrar a que explodiu.
- N+1 é um **sinal textual**: busca dentro de loop/map num resolver.
  Pode haver falso positivo (busca barata em memória) e falso
  negativo (N+1 via função auxiliar). A evidência vem com
  arquivo:linha para você conferir em segundos.
- Documentos GraphQL embutidos em template string (`gql\`…\``) dentro
  de `.ts` ainda não são extraídos; aponte o `scan` para os arquivos
  `.graphql` do projeto.
- A convenção de "nullable obrigatório" é a declarada acima (`id` ou
  descrição dizendo "obrigatório"). Se o seu time usa outra, os
  achados dessa regra são só um convite para conversar.

## Licença

MIT © 2026 allyxzs. Veja [LICENSE](LICENSE).
