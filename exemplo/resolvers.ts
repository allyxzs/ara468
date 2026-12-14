// Resolvers de exemplo da loja (texto auditado, nunca executado).
export const resolvers = {
  Pedido: {
    itens: async (pedido: any, _args: any, ctx: any) => {
      return Promise.all(
        pedido.itemIds.map(async (id: string) => {
          return ctx.db.item.findUnique({ where: { id } });
        }),
      );
    },
  },
  Produto: {
    categoria: (produto: any, _args: any, ctx: any) =>
      ctx.loaders.categoria.load(produto.categoriaId),
  },
};
