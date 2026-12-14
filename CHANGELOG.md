# Changelog

## 1.0.0 — 2026-12-14

- Primeira versão do ARA 468 Consulta, auditor local de GraphQL.
- Parser SDL próprio em TypeScript (Node 22+, zero dependências):
  tipos, interfaces, inputs, enums, unions, scalars, diretivas,
  extensões, operações e fragmentos.
- Regras: lista sem paginação, deprecado sem motivo ou ainda
  consultado, tipo/campo sem descrição, mutation sem tipo Input,
  nullable que parece obrigatório pela convenção declarada, campo
  que o schema não tem, fragmento não usado/cíclico/inexistente,
  profundidade e complexidade estimadas de query e sinal textual
  de N+1 em resolvers locais.
- CLI `demo`/`scan`/`serve`/`grafico`/`help`, labirinto de cerca
  viva em 127.0.0.1:4680 com API JSON e fio vermelho animado.
- Loja de exemplo determinística: 13 tipos, 47 campos, 6 operações,
  20 achados (alto 5, médio 11, baixo 4), nota 12/100,
  profundidade máxima 10 e complexidade máxima 2524.
