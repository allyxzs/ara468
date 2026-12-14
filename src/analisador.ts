// analisador.ts — núcleo do ARA 468 Consulta.
//
// Auditor local de GraphQL: parser SDL próprio (zero dependências),
// inventário de tipos/campos/argumentos/diretivas/operações/fragmentos
// e regras de auditoria sobre schema + documentos de operação.
// Só lê texto: o código auditado nunca é executado e nada acessa a rede.
// Sinais de N+1 em resolvers são textuais (busca dentro de loop/map).

export interface ArquivoFonte {
  caminho: string;
  conteudo: string;
}

export type Severidade = "alto" | "medio" | "baixo";

export interface Achado {
  regra: string;
  severidade: Severidade;
  tipo: string;
  campo: string;
  arquivo: string;
  linha: number;
  mensagem: string;
  sugestao: string;
}

export interface ArgumentoInfo {
  nome: string;
  tipo: string;
  descricao: string;
}

export interface CampoInfo {
  nome: string;
  tipo: string;
  descricao: string;
  deprecado: boolean;
  argumentos: ArgumentoInfo[];
}

export interface TipoInfo {
  nome: string;
  especie: string;
  descricao: string;
  campos: CampoInfo[];
  valores: string[];
}

export interface OperacaoInfo {
  nome: string;
  especie: string;
  arquivo: string;
  linha: number;
  profundidade: number;
  complexidade: number;
  campos: number;
}

export interface Relatorio {
  resumo: {
    arquivos: number;
    tipos: number;
    campos: number;
    argumentos: number;
    diretivas: number;
    operacoes: number;
    fragmentos: number;
    achados: number;
    altos: number;
    medios: number;
    baixos: number;
    nota: number;
    profundidadeMaxima: number;
    complexidadeMaxima: number;
  };
  tipos: TipoInfo[];
  operacoes: OperacaoInfo[];
  fragmentos: { nome: string; tipo: string; arquivo: string; linha: number }[];
  achados: Achado[];
}

export const LIMITE_PROFUNDIDADE = 7;
export const LIMITE_COMPLEXIDADE = 100;
export const FATOR_LISTA = 10;

const ARGUMENTOS_PAGINACAO = new Set([
  "first",
  "last",
  "after",
  "before",
  "limit",
  "offset",
]);

// Convenção declarada do Consulta: campo chamado "id" e campo cuja
// descrição diz "obrigatório" não podem ser nullable.
const NOMES_OBRIGATORIOS = new Set(["id"]);

const ESCALARES = new Set(["String", "Int", "Float", "Boolean", "ID"]);

// ---------------------------------------------------------------------
// Tokenizador GraphQL
// ---------------------------------------------------------------------

interface Token {
  especie: "nome" | "string" | "numero" | "pontuacao" | "spread" | "fim";
  valor: string;
  linha: number;
  coluna: number;
}

function tokenizar(texto: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let linha = 1;
  let inicioLinha = 0;
  const coluna = () => i - inicioLinha + 1;
  while (i < texto.length) {
    const c = texto[i];
    if (c === "\n") {
      linha++;
      i++;
      inicioLinha = i;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r" || c === "," || c === "\uFEFF") {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < texto.length && texto[i] !== "\n") i++;
      continue;
    }
    if (texto.startsWith("...", i)) {
      tokens.push({ especie: "spread", valor: "...", linha, coluna: coluna() });
      i += 3;
      continue;
    }
    if (texto.startsWith('"""', i)) {
      const linhaInicio = linha;
      const colunaInicio = coluna();
      i += 3;
      let valor = "";
      while (i < texto.length && !texto.startsWith('"""', i)) {
        if (texto.startsWith('\\"""', i)) {
          valor += '"""';
          i += 4;
          continue;
        }
        if (texto[i] === "\n") {
          linha++;
          valor += "\n";
          i++;
          inicioLinha = i;
          continue;
        }
        valor += texto[i];
        i++;
      }
      i += 3;
      tokens.push({ especie: "string", valor: valor.trim(), linha: linhaInicio, coluna: colunaInicio });
      continue;
    }
    if (c === '"') {
      const linhaInicio = linha;
      const colunaInicio = coluna();
      i++;
      let valor = "";
      while (i < texto.length && texto[i] !== '"' && texto[i] !== "\n") {
        if (texto[i] === "\\" && i + 1 < texto.length) {
          const esc = texto[i + 1];
          const mapa: Record<string, string> = {
            n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", "/": "/", "\\": "\\", '"': '"',
          };
          if (esc === "u") {
            const hex = texto.slice(i + 2, i + 6);
            valor += String.fromCharCode(parseInt(hex, 16) || 0);
            i += 6;
          } else {
            valor += mapa[esc] ?? esc;
            i += 2;
          }
          continue;
        }
        valor += texto[i];
        i++;
      }
      i++;
      tokens.push({ especie: "string", valor, linha: linhaInicio, coluna: colunaInicio });
      continue;
    }
    if (/[_A-Za-z]/.test(c)) {
      const inicio = i;
      const col = coluna();
      while (i < texto.length && /[_0-9A-Za-z]/.test(texto[i])) i++;
      tokens.push({ especie: "nome", valor: texto.slice(inicio, i), linha, coluna: col });
      continue;
    }
    if (/[-0-9]/.test(c)) {
      const inicio = i;
      const col = coluna();
      while (i < texto.length && /[-+0-9.eE]/.test(texto[i])) i++;
      tokens.push({ especie: "numero", valor: texto.slice(inicio, i), linha, coluna: col });
      continue;
    }
    if ("{}()[]:$=@!|&".includes(c)) {
      tokens.push({ especie: "pontuacao", valor: c, linha, coluna: coluna() });
      i++;
      continue;
    }
    i++;
  }
  tokens.push({ especie: "fim", valor: "", linha, coluna: coluna() });
  return tokens;
}

// ---------------------------------------------------------------------
// Estruturas do parser
// ---------------------------------------------------------------------

interface TipoRef {
  texto: string;
  nome: string;
  lista: boolean;
  naoNulo: boolean;
}

interface DiretivaUso {
  nome: string;
  argumentos: Record<string, string>;
  linha: number;
}

interface ArgumentoDef {
  nome: string;
  tipo: TipoRef;
  descricao: string;
  linha: number;
}

interface CampoDef {
  nome: string;
  tipo: TipoRef;
  descricao: string;
  argumentos: ArgumentoDef[];
  diretivas: DiretivaUso[];
  arquivo: string;
  linha: number;
}

interface ValorEnum {
  nome: string;
  descricao: string;
  diretivas: DiretivaUso[];
  arquivo: string;
  linha: number;
}

interface TipoDef {
  nome: string;
  especie: string;
  descricao: string;
  campos: CampoDef[];
  valores: ValorEnum[];
  membros: string[];
  arquivo: string;
  linha: number;
}

interface Selecao {
  especie: "campo" | "fragmento" | "inline";
  nome: string;
  tipoCondicao: string;
  argumentos: string[];
  filhos: Selecao[];
  linha: number;
}

interface OperacaoDef {
  nome: string;
  especie: string;
  selecoes: Selecao[];
  arquivo: string;
  linha: number;
}

interface FragmentoDef {
  nome: string;
  tipo: string;
  selecoes: Selecao[];
  arquivo: string;
  linha: number;
}

interface Documento {
  tipos: TipoDef[];
  operacoes: OperacaoDef[];
  fragmentos: FragmentoDef[];
  diretivasDefinidas: { nome: string; arquivo: string; linha: number }[];
  raizes: Record<string, string>;
}

class Parser {
  private tokens: Token[];
  private pos = 0;
  private arquivo: string;

  constructor(texto: string, arquivo: string) {
    this.tokens = tokenizar(texto);
    this.arquivo = arquivo;
  }

  private atual(): Token {
    return this.tokens[Math.min(this.pos, this.tokens.length - 1)];
  }

  private avancar(): Token {
    const t = this.atual();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  private ehPontuacao(v: string): boolean {
    const t = this.atual();
    return t.especie === "pontuacao" && t.valor === v;
  }

  private ehNome(v?: string): boolean {
    const t = this.atual();
    return t.especie === "nome" && (v === undefined || t.valor === v);
  }

  private esperarPontuacao(v: string): boolean {
    if (this.ehPontuacao(v)) {
      this.avancar();
      return true;
    }
    return false;
  }

  private descricaoOpcional(): string {
    if (this.atual().especie === "string") return this.avancar().valor;
    return "";
  }

  private pularValor(): string {
    const t = this.atual();
    if (t.especie === "string" || t.especie === "numero" || t.especie === "nome") {
      this.avancar();
      return t.valor;
    }
    if (this.ehPontuacao("$")) {
      this.avancar();
      if (this.ehNome()) this.avancar();
      return "";
    }
    if (this.ehPontuacao("[")) {
      this.avancar();
      while (!this.ehPontuacao("]") && this.atual().especie !== "fim") this.pularValor();
      this.esperarPontuacao("]");
      return "";
    }
    if (this.ehPontuacao("{")) {
      this.avancar();
      while (!this.ehPontuacao("}") && this.atual().especie !== "fim") {
        if (this.ehNome()) this.avancar();
        this.esperarPontuacao(":");
        this.pularValor();
      }
      this.esperarPontuacao("}");
      return "";
    }
    this.avancar();
    return "";
  }

  private diretivas(): DiretivaUso[] {
    const usos: DiretivaUso[] = [];
    while (this.ehPontuacao("@")) {
      const arroba = this.avancar();
      if (!this.ehNome()) break;
      const nome = this.avancar().valor;
      const argumentos: Record<string, string> = {};
      if (this.esperarPontuacao("(")) {
        while (!this.ehPontuacao(")") && this.atual().especie !== "fim") {
          this.descricaoOpcional();
          if (!this.ehNome()) {
            this.avancar();
            continue;
          }
          const chave = this.avancar().valor;
          this.esperarPontuacao(":");
          argumentos[chave] = this.pularValor();
        }
        this.esperarPontuacao(")");
      }
      usos.push({ nome, argumentos, linha: arroba.linha });
    }
    return usos;
  }

  private tipoRef(): TipoRef {
    let ref: TipoRef;
    if (this.esperarPontuacao("[")) {
      const interno = this.tipoRef();
      this.esperarPontuacao("]");
      ref = { texto: `[${interno.texto}]`, nome: interno.nome, lista: true, naoNulo: false };
    } else if (this.ehNome()) {
      const nome = this.avancar().valor;
      ref = { texto: nome, nome, lista: false, naoNulo: false };
    } else {
      this.avancar();
      ref = { texto: "?", nome: "?", lista: false, naoNulo: false };
    }
    if (this.esperarPontuacao("!")) {
      ref.texto += "!";
      ref.naoNulo = true;
    }
    return ref;
  }

  private argumentosDef(): ArgumentoDef[] {
    const args: ArgumentoDef[] = [];
    if (!this.esperarPontuacao("(")) return args;
    while (!this.ehPontuacao(")") && this.atual().especie !== "fim") {
      const descricao = this.descricaoOpcional();
      if (!this.ehNome()) {
        this.avancar();
        continue;
      }
      const nomeTok = this.avancar();
      this.esperarPontuacao(":");
      const tipo = this.tipoRef();
      if (this.esperarPontuacao("=")) this.pularValor();
      this.diretivas();
      args.push({ nome: nomeTok.valor, tipo, descricao, linha: nomeTok.linha });
    }
    this.esperarPontuacao(")");
    return args;
  }

  private campos(especie: string): CampoDef[] {
    const lista: CampoDef[] = [];
    if (!this.esperarPontuacao("{")) return lista;
    while (!this.ehPontuacao("}") && this.atual().especie !== "fim") {
      const descricao = this.descricaoOpcional();
      if (!this.ehNome()) {
        this.avancar();
        continue;
      }
      const nomeTok = this.avancar();
      const argumentos = especie === "input" ? [] : this.argumentosDef();
      this.esperarPontuacao(":");
      const tipo = this.tipoRef();
      if (this.esperarPontuacao("=")) this.pularValor();
      const diretivas = this.diretivas();
      lista.push({
        nome: nomeTok.valor,
        tipo,
        descricao,
        argumentos,
        diretivas,
        arquivo: this.arquivo,
        linha: nomeTok.linha,
      });
    }
    this.esperarPontuacao("}");
    return lista;
  }

  private selecoes(): Selecao[] {
    const lista: Selecao[] = [];
    if (!this.esperarPontuacao("{")) return lista;
    while (!this.ehPontuacao("}") && this.atual().especie !== "fim") {
      const t = this.atual();
      if (t.especie === "spread") {
        this.avancar();
        if (this.ehNome("on")) {
          this.avancar();
          const tipo = this.ehNome() ? this.avancar().valor : "";
          this.diretivas();
          const filhos = this.selecoes();
          lista.push({ especie: "inline", nome: "", tipoCondicao: tipo, argumentos: [], filhos, linha: t.linha });
        } else if (this.ehNome()) {
          const nome = this.avancar().valor;
          this.diretivas();
          lista.push({ especie: "fragmento", nome, tipoCondicao: "", argumentos: [], filhos: [], linha: t.linha });
        } else {
          this.diretivas();
          const filhos = this.selecoes();
          lista.push({ especie: "inline", nome: "", tipoCondicao: "", argumentos: [], filhos, linha: t.linha });
        }
        continue;
      }
      if (!this.ehNome()) {
        this.avancar();
        continue;
      }
      const nomeTok = this.avancar();
      let nome = nomeTok.valor;
      if (this.esperarPontuacao(":")) {
        if (this.ehNome()) nome = this.avancar().valor;
      }
      const argumentos: string[] = [];
      if (this.esperarPontuacao("(")) {
        while (!this.ehPontuacao(")") && this.atual().especie !== "fim") {
          if (this.ehNome()) {
            argumentos.push(this.avancar().valor);
            this.esperarPontuacao(":");
            this.pularValor();
          } else {
            this.avancar();
          }
        }
        this.esperarPontuacao(")");
      }
      this.diretivas();
      const filhos = this.ehPontuacao("{") ? this.selecoes() : [];
      lista.push({ especie: "campo", nome, tipoCondicao: "", argumentos, filhos, linha: nomeTok.linha });
    }
    this.esperarPontuacao("}");
    return lista;
  }

  documento(): Documento {
    const doc: Documento = {
      tipos: [],
      operacoes: [],
      fragmentos: [],
      diretivasDefinidas: [],
      raizes: {},
    };
    while (this.atual().especie !== "fim") {
      const descricao = this.descricaoOpcional();
      const t = this.atual();
      if (t.especie === "pontuacao" && t.valor === "{") {
        const selecoes = this.selecoes();
        doc.operacoes.push({ nome: "(anônima)", especie: "query", selecoes, arquivo: this.arquivo, linha: t.linha });
        continue;
      }
      if (t.especie !== "nome") {
        this.avancar();
        continue;
      }
      const palavra = t.valor;
      if (palavra === "extend") {
        this.avancar();
        this.definicaoTipo(doc, descricao, true);
        continue;
      }
      if (["type", "interface", "input", "enum", "union", "scalar"].includes(palavra)) {
        this.definicaoTipo(doc, descricao, false);
        continue;
      }
      if (palavra === "schema") {
        this.avancar();
        this.diretivas();
        if (this.esperarPontuacao("{")) {
          while (!this.ehPontuacao("}") && this.atual().especie !== "fim") {
            if (this.ehNome()) {
              const chave = this.avancar().valor;
              this.esperarPontuacao(":");
              if (this.ehNome()) doc.raizes[chave] = this.avancar().valor;
            } else {
              this.avancar();
            }
          }
          this.esperarPontuacao("}");
        }
        continue;
      }
      if (palavra === "directive") {
        this.avancar();
        this.esperarPontuacao("@");
        const nomeTok = this.ehNome() ? this.avancar() : t;
        this.argumentosDef();
        if (this.ehNome("repeatable")) this.avancar();
        if (this.ehNome("on")) {
          this.avancar();
          this.esperarPontuacao("|");
          while (this.ehNome()) {
            this.avancar();
            if (!this.esperarPontuacao("|")) break;
          }
        }
        doc.diretivasDefinidas.push({ nome: nomeTok.valor, arquivo: this.arquivo, linha: nomeTok.linha });
        continue;
      }
      if (palavra === "query" || palavra === "mutation" || palavra === "subscription") {
        this.avancar();
        const nome = this.ehNome() ? this.avancar().valor : "(anônima)";
        this.argumentosDef();
        this.diretivas();
        const selecoes = this.selecoes();
        doc.operacoes.push({ nome, especie: palavra, selecoes, arquivo: this.arquivo, linha: t.linha });
        continue;
      }
      if (palavra === "fragment") {
        this.avancar();
        const nome = this.ehNome() ? this.avancar().valor : "?";
        if (this.ehNome("on")) this.avancar();
        const tipo = this.ehNome() ? this.avancar().valor : "";
        this.diretivas();
        const selecoes = this.selecoes();
        doc.fragmentos.push({ nome, tipo, selecoes, arquivo: this.arquivo, linha: t.linha });
        continue;
      }
      this.avancar();
    }
    return doc;
  }

  private definicaoTipo(doc: Documento, descricao: string, extensao: boolean): void {
    const palavraTok = this.avancar();
    const especie = palavraTok.valor;
    if (!this.ehNome()) return;
    const nomeTok = this.avancar();
    const tipo: TipoDef = {
      nome: nomeTok.valor,
      especie,
      descricao,
      campos: [],
      valores: [],
      membros: [],
      arquivo: this.arquivo,
      linha: nomeTok.linha,
    };
    if (this.ehNome("implements")) {
      this.avancar();
      this.esperarPontuacao("&");
      while (this.ehNome()) {
        this.avancar();
        if (!this.esperarPontuacao("&")) break;
      }
    }
    this.diretivas();
    if (especie === "type" || especie === "interface" || especie === "input") {
      tipo.campos = this.campos(especie);
    } else if (especie === "enum") {
      if (this.esperarPontuacao("{")) {
        while (!this.ehPontuacao("}") && this.atual().especie !== "fim") {
          const descValor = this.descricaoOpcional();
          if (!this.ehNome()) {
            this.avancar();
            continue;
          }
          const valorTok = this.avancar();
          const diretivas = this.diretivas();
          tipo.valores.push({
            nome: valorTok.valor,
            descricao: descValor,
            diretivas,
            arquivo: this.arquivo,
            linha: valorTok.linha,
          });
        }
        this.esperarPontuacao("}");
      }
    } else if (especie === "union") {
      if (this.esperarPontuacao("=")) {
        this.esperarPontuacao("|");
        while (this.ehNome()) {
          tipo.membros.push(this.avancar().valor);
          if (!this.esperarPontuacao("|")) break;
        }
      }
    }
    if (extensao) tipo.descricao = tipo.descricao || "";
    doc.tipos.push(tipo);
  }
}

export function ehGraphQL(caminho: string): boolean {
  return /\.(graphql|gql)$/i.test(caminho);
}

export function ehResolver(caminho: string): boolean {
  return /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rb|java)$/i.test(caminho);
}

export function extensaoSuportada(caminho: string): boolean {
  return ehGraphQL(caminho) || ehResolver(caminho);
}

// ---------------------------------------------------------------------
// Regras de auditoria
// ---------------------------------------------------------------------

function deprecado(diretivas: DiretivaUso[]): DiretivaUso | undefined {
  return diretivas.find((d) => d.nome === "deprecated");
}

function motivoDeprecacao(d: DiretivaUso): string {
  return (d.argumentos["reason"] ?? "").trim();
}

const RE_LOOP = /\.(map|forEach)\s*\(|\bfor\s*\(|\bfor\s+[\w$]+\s+(of|in)\b|\bwhile\s*\(/;
const RE_BUSCA =
  /\b(findUnique|findFirst|findMany|findById|findOne)\s*\(|\.query\s*\(|\bfetch\s*\(|\baxios\.\w+\s*\(|\bprisma\.\w+\.\w+\s*\(|\bdb\.\w+\.\w+\s*\(|\.find\s*\(/;
const RE_LOTE = /DataLoader|loadMany|dataloader/;

function auditarResolvers(arquivo: ArquivoFonte, achados: Achado[]): void {
  const linhas = arquivo.conteudo.split("\n");
  for (let i = 0; i < linhas.length; i++) {
    if (!RE_LOOP.test(linhas[i])) continue;
    const fim = Math.min(linhas.length, i + 9);
    for (let j = i; j < fim; j++) {
      if (RE_LOTE.test(linhas[j])) break;
      if (RE_BUSCA.test(linhas[j])) {
        achados.push({
          regra: "n-mais-um",
          severidade: "alto",
          tipo: "(resolver)",
          campo: "",
          arquivo: arquivo.caminho,
          linha: j + 1,
          mensagem:
            `busca dentro de loop/map (loop na linha ${i + 1}, busca na linha ${j + 1}): ` +
            `sinal textual de N+1 — uma ida ao banco por item`,
          sugestao: "agrupe com DataLoader/loadMany ou busque tudo de uma vez com where in",
        });
        break;
      }
    }
  }
}

export function analisarArquivos(fontes: ArquivoFonte[]): Relatorio {
  const achados: Achado[] = [];
  const tiposPorNome = new Map<string, TipoDef>();
  const operacoes: OperacaoDef[] = [];
  const fragmentos: FragmentoDef[] = [];
  const diretivasDefinidas: { nome: string; arquivo: string; linha: number }[] = [];
  const raizes: Record<string, string> = {};

  for (const fonte of fontes) {
    if (ehGraphQL(fonte.caminho)) {
      const doc = new Parser(fonte.conteudo, fonte.caminho).documento();
      for (const tipo of doc.tipos) {
        const existente = tiposPorNome.get(tipo.nome);
        if (existente) {
          existente.campos.push(...tipo.campos);
          existente.valores.push(...tipo.valores);
          existente.membros.push(...tipo.membros);
          if (!existente.descricao && tipo.descricao) existente.descricao = tipo.descricao;
        } else {
          tiposPorNome.set(tipo.nome, tipo);
        }
      }
      operacoes.push(...doc.operacoes);
      fragmentos.push(...doc.fragmentos);
      diretivasDefinidas.push(...doc.diretivasDefinidas);
      Object.assign(raizes, doc.raizes);
    } else if (ehResolver(fonte.caminho)) {
      auditarResolvers(fonte, achados);
    }
  }

  const tipos = [...tiposPorNome.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const fragmentosPorNome = new Map(fragmentos.map((f) => [f.nome, f]));
  const raizQuery = raizes["query"] ?? "Query";
  const raizMutation = raizes["mutation"] ?? "Mutation";
  const raizSubscription = raizes["subscription"] ?? "Subscription";

  const composto = (nome: string): boolean => {
    const t = tiposPorNome.get(nome);
    return !!t && (t.especie === "type" || t.especie === "interface" || t.especie === "union");
  };

  // Regras sobre o schema -------------------------------------------------
  for (const tipo of tipos) {
    if (!tipo.descricao) {
      achados.push({
        regra: "sem-descricao",
        severidade: "baixo",
        tipo: tipo.nome,
        campo: "",
        arquivo: tipo.arquivo,
        linha: tipo.linha,
        mensagem: `tipo ${tipo.nome} sem descrição no schema`,
        sugestao: "escreva uma descrição curta: é a documentação que o cliente enxerga",
      });
    }
    for (const campo of tipo.campos) {
      const onde = `${tipo.nome}.${campo.nome}`;
      if (!campo.descricao) {
        achados.push({
          regra: "sem-descricao",
          severidade: "baixo",
          tipo: tipo.nome,
          campo: campo.nome,
          arquivo: campo.arquivo,
          linha: campo.linha,
          mensagem: `campo ${onde} sem descrição no schema`,
          sugestao: "descreva o campo em uma linha, com unidade e formato quando houver",
        });
      }
      const dep = deprecado(campo.diretivas);
      if (dep && !motivoDeprecacao(dep)) {
        achados.push({
          regra: "deprecado-sem-motivo",
          severidade: "medio",
          tipo: tipo.nome,
          campo: campo.nome,
          arquivo: campo.arquivo,
          linha: campo.linha,
          mensagem: `campo ${onde} está @deprecated sem reason`,
          sugestao: 'diga o substituto: @deprecated(reason: "Use X")',
        });
      }
      if (
        campo.tipo.lista &&
        composto(campo.tipo.nome) &&
        !campo.argumentos.some((a) => ARGUMENTOS_PAGINACAO.has(a.nome))
      ) {
        achados.push({
          regra: "lista-sem-paginacao",
          severidade: "medio",
          tipo: tipo.nome,
          campo: campo.nome,
          arquivo: campo.arquivo,
          linha: campo.linha,
          mensagem: `campo ${onde} devolve lista de ${campo.tipo.nome} sem paginação (sem first/after/limit)`,
          sugestao: "aceite first/after (cursor) ou limit/offset e imponha um teto",
        });
      }
      const obrigatorioDeclarado =
        NOMES_OBRIGATORIOS.has(campo.nome) || /obrigat[óo]ri/i.test(campo.descricao);
      if (obrigatorioDeclarado && !campo.tipo.naoNulo && tipo.especie === "type") {
        achados.push({
          regra: "nullable-obrigatorio",
          severidade: "medio",
          tipo: tipo.nome,
          campo: campo.nome,
          arquivo: campo.arquivo,
          linha: campo.linha,
          mensagem: `campo ${onde} parece obrigatório pela convenção declarada, mas é nullable (${campo.tipo.texto})`,
          sugestao: `marque como ${campo.tipo.texto}! ou ajuste a descrição se ele pode faltar`,
        });
      }
      if (tipo.nome === raizMutation && campo.argumentos.length > 0) {
        const temInput = campo.argumentos.some((a) => {
          const alvo = tiposPorNome.get(a.tipo.nome);
          return (alvo && alvo.especie === "input") || /Input$/.test(a.tipo.nome);
        });
        if (!temInput) {
          achados.push({
            regra: "mutation-sem-input",
            severidade: "medio",
            tipo: tipo.nome,
            campo: campo.nome,
            arquivo: campo.arquivo,
            linha: campo.linha,
            mensagem:
              `mutation ${campo.nome} recebe ${campo.argumentos.map((a) => a.nome).join(", ")} ` +
              `solto(s), sem um tipo Input`,
            sugestao: `agrupe em ${campo.nome[0].toUpperCase()}${campo.nome.slice(1)}Input: evolui sem quebrar a assinatura`,
          });
        }
      }
    }
    for (const valor of tipo.valores) {
      const dep = deprecado(valor.diretivas);
      if (dep && !motivoDeprecacao(dep)) {
        achados.push({
          regra: "deprecado-sem-motivo",
          severidade: "medio",
          tipo: tipo.nome,
          campo: valor.nome,
          arquivo: valor.arquivo,
          linha: valor.linha,
          mensagem: `valor ${tipo.nome}.${valor.nome} está @deprecated sem reason`,
          sugestao: 'diga o substituto: @deprecated(reason: "Use X")',
        });
      }
    }
  }

  // Fragmentos: uso alcançável e ciclos ----------------------------------
  const spreadsDe = (selecoes: Selecao[]): string[] => {
    const nomes: string[] = [];
    for (const s of selecoes) {
      if (s.especie === "fragmento") nomes.push(s.nome);
      nomes.push(...spreadsDe(s.filhos));
    }
    return nomes;
  };

  const alcancaveis = new Set<string>();
  const fila: string[] = [];
  for (const op of operacoes) fila.push(...spreadsDe(op.selecoes));
  while (fila.length > 0) {
    const nome = fila.pop() as string;
    if (alcancaveis.has(nome)) continue;
    alcancaveis.add(nome);
    const frag = fragmentosPorNome.get(nome);
    if (frag) fila.push(...spreadsDe(frag.selecoes));
  }
  for (const frag of fragmentos) {
    if (!alcancaveis.has(frag.nome)) {
      achados.push({
        regra: "fragmento-nao-usado",
        severidade: "baixo",
        tipo: frag.tipo,
        campo: frag.nome,
        arquivo: frag.arquivo,
        linha: frag.linha,
        mensagem: `fragmento ${frag.nome} (em ${frag.tipo}) não é usado por nenhuma operação`,
        sugestao: "apague o fragmento ou use-o: fragmento morto vira ruído no labirinto",
      });
    }
  }

  const ciclosVistos = new Set<string>();
  const pilha: string[] = [];
  const visitados = new Set<string>();
  const dfsCiclo = (nome: string): void => {
    const indice = pilha.indexOf(nome);
    if (indice >= 0) {
      const ciclo = pilha.slice(indice);
      const chave = [...ciclo].sort().join(">");
      if (!ciclosVistos.has(chave)) {
        ciclosVistos.add(chave);
        const frag = fragmentosPorNome.get(nome);
        achados.push({
          regra: "fragmento-ciclico",
          severidade: "alto",
          tipo: frag?.tipo ?? "",
          campo: nome,
          arquivo: frag?.arquivo ?? "",
          linha: frag?.linha ?? 1,
          mensagem: `fragmento cíclico: ${[...ciclo, nome].join(" → ")} (o fio volta para a mesma clareira)`,
          sugestao: "quebre o ciclo: fragmento recursivo não existe em GraphQL, limite a profundidade na query",
        });
      }
      return;
    }
    if (visitados.has(nome)) return;
    const frag = fragmentosPorNome.get(nome);
    if (!frag) return;
    pilha.push(nome);
    for (const filho of spreadsDe(frag.selecoes)) dfsCiclo(filho);
    pilha.pop();
    visitados.add(nome);
  };
  for (const frag of fragmentos) dfsCiclo(frag.nome);

  // Operações: campos, deprecados, profundidade e complexidade ----------
  interface Medida {
    profundidade: number;
    complexidade: number;
    campos: number;
  }

  const medir = (
    selecoes: Selecao[],
    tipoPai: string,
    op: OperacaoDef,
    fragmentosNaPilha: Set<string>,
  ): Medida => {
    let profundidade = 0;
    let complexidade = 0;
    let campos = 0;
    const pai = tiposPorNome.get(tipoPai);
    for (const sel of selecoes) {
      if (sel.especie === "fragmento") {
        const frag = fragmentosPorNome.get(sel.nome);
        if (!frag) {
          achados.push({
            regra: "fragmento-inexistente",
            severidade: "alto",
            tipo: tipoPai,
            campo: sel.nome,
            arquivo: op.arquivo,
            linha: sel.linha,
            mensagem: `operação ${op.nome} usa o fragmento ${sel.nome}, que não existe`,
            sugestao: "defina o fragmento ou corrija o nome do spread",
          });
          continue;
        }
        if (fragmentosNaPilha.has(sel.nome)) continue;
        fragmentosNaPilha.add(sel.nome);
        const sub = medir(frag.selecoes, frag.tipo, op, fragmentosNaPilha);
        fragmentosNaPilha.delete(sel.nome);
        profundidade = Math.max(profundidade, sub.profundidade);
        complexidade += sub.complexidade;
        campos += sub.campos;
        continue;
      }
      if (sel.especie === "inline") {
        const sub = medir(sel.filhos, sel.tipoCondicao || tipoPai, op, fragmentosNaPilha);
        profundidade = Math.max(profundidade, sub.profundidade);
        complexidade += sub.complexidade;
        campos += sub.campos;
        continue;
      }
      campos++;
      if (sel.nome === "__typename") {
        profundidade = Math.max(profundidade, 1);
        complexidade += 1;
        continue;
      }
      const campoDef = pai?.campos.find((c) => c.nome === sel.nome);
      if (pai && composto(tipoPai) && !campoDef) {
        achados.push({
          regra: "campo-inexistente",
          severidade: "alto",
          tipo: tipoPai,
          campo: sel.nome,
          arquivo: op.arquivo,
          linha: sel.linha,
          mensagem: `operação ${op.nome} pede ${tipoPai}.${sel.nome}, que o schema não tem`,
          sugestao: "corrija o nome do campo ou adicione-o ao schema antes de publicar a query",
        });
        profundidade = Math.max(profundidade, 1);
        complexidade += 1;
        continue;
      }
      if (campoDef && deprecado(campoDef.diretivas)) {
        achados.push({
          regra: "deprecado-consultado",
          severidade: "alto",
          tipo: tipoPai,
          campo: sel.nome,
          arquivo: op.arquivo,
          linha: sel.linha,
          mensagem: `operação ${op.nome} ainda consulta ${tipoPai}.${sel.nome}, que está @deprecated`,
          sugestao: "migre a operação para o campo substituto antes da remoção",
        });
      }
      const tipoFilho = campoDef ? campoDef.tipo.nome : "";
      const sub = sel.filhos.length > 0
        ? medir(sel.filhos, tipoFilho, op, fragmentosNaPilha)
        : { profundidade: 0, complexidade: 0, campos: 0 };
      campos += sub.campos;
      profundidade = Math.max(profundidade, 1 + sub.profundidade);
      const fator = campoDef && campoDef.tipo.lista ? FATOR_LISTA : 1;
      complexidade += 1 + fator * sub.complexidade;
    }
    return { profundidade, complexidade, campos };
  };

  const operacoesInfo: OperacaoInfo[] = [];
  for (const op of operacoes) {
    const raiz =
      op.especie === "mutation"
        ? raizMutation
        : op.especie === "subscription"
          ? raizSubscription
          : raizQuery;
    const medida = medir(op.selecoes, raiz, op, new Set());
    operacoesInfo.push({
      nome: op.nome,
      especie: op.especie,
      arquivo: op.arquivo,
      linha: op.linha,
      profundidade: medida.profundidade,
      complexidade: medida.complexidade,
      campos: medida.campos,
    });
    if (medida.profundidade > LIMITE_PROFUNDIDADE) {
      achados.push({
        regra: "query-profunda",
        severidade: "alto",
        tipo: raiz,
        campo: op.nome,
        arquivo: op.arquivo,
        linha: op.linha,
        mensagem:
          `operação ${op.nome} tem profundidade ${medida.profundidade} ` +
          `(limite ${LIMITE_PROFUNDIDADE}): o fio de lã atravessa clareiras demais`,
        sugestao: "corte níveis, pagine as listas do caminho ou divida em duas consultas",
      });
    }
    if (medida.complexidade > LIMITE_COMPLEXIDADE) {
      achados.push({
        regra: "query-complexa",
        severidade: "medio",
        tipo: raiz,
        campo: op.nome,
        arquivo: op.arquivo,
        linha: op.linha,
        mensagem:
          `operação ${op.nome} tem complexidade estimada ${medida.complexidade} ` +
          `(limite ${LIMITE_COMPLEXIDADE}; lista multiplica os filhos por ${FATOR_LISTA})`,
        sugestao: "peça menos campos, pagine e evite lista dentro de lista",
      });
    }
  }

  const ordemSeveridade: Record<Severidade, number> = { alto: 0, medio: 1, baixo: 2 };
  achados.sort(
    (a, b) =>
      ordemSeveridade[a.severidade] - ordemSeveridade[b.severidade] ||
      a.regra.localeCompare(b.regra) ||
      a.arquivo.localeCompare(b.arquivo) ||
      a.linha - b.linha,
  );

  const altos = achados.filter((a) => a.severidade === "alto").length;
  const medios = achados.filter((a) => a.severidade === "medio").length;
  const baixos = achados.filter((a) => a.severidade === "baixo").length;
  const nota = Math.max(0, 100 - altos * 8 - medios * 4 - baixos * 1);

  return {
    resumo: {
      arquivos: fontes.length,
      tipos: tipos.length,
      campos: tipos.reduce((s, t) => s + t.campos.length, 0),
      argumentos: tipos.reduce(
        (s, t) => s + t.campos.reduce((s2, c) => s2 + c.argumentos.length, 0),
        0,
      ),
      diretivas: diretivasDefinidas.length,
      operacoes: operacoes.length,
      fragmentos: fragmentos.length,
      achados: achados.length,
      altos,
      medios,
      baixos,
      nota,
      profundidadeMaxima: Math.max(0, ...operacoesInfo.map((o) => o.profundidade)),
      complexidadeMaxima: Math.max(0, ...operacoesInfo.map((o) => o.complexidade)),
    },
    tipos: tipos.map((t) => ({
      nome: t.nome,
      especie: t.especie,
      descricao: t.descricao,
      campos: t.campos.map((c) => ({
        nome: c.nome,
        tipo: c.tipo.texto,
        descricao: c.descricao,
        deprecado: !!deprecado(c.diretivas),
        argumentos: c.argumentos.map((a) => ({
          nome: a.nome,
          tipo: a.tipo.texto,
          descricao: a.descricao,
        })),
      })),
      valores: t.valores.map((v) => v.nome),
    })),
    operacoes: operacoesInfo,
    fragmentos: fragmentos.map((f) => ({
      nome: f.nome,
      tipo: f.tipo,
      arquivo: f.arquivo,
      linha: f.linha,
    })),
    achados,
  };
}
