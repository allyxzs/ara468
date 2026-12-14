// main.ts — CLI do ARA 468 Consulta.
//
//   bin/ara468 demo             audita a loja de exemplo embutida
//   bin/ara468 scan <pasta>     audita schema/operações/resolvers da pasta
//   bin/ara468 serve [porta]    labirinto web em 127.0.0.1:4680
//   bin/ara468 grafico          imprime o SVG determinístico
//   bin/ara468 help             esta ajuda
//
// Tudo local: nenhum arquivo sai da máquina e o código auditado
// nunca é executado — só lido como texto.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { analisarArquivos, extensaoSuportada } from "./analisador.ts";
import type { ArquivoFonte, Relatorio } from "./analisador.ts";
import { FONTES_EXEMPLO } from "./exemplo.ts";
import { gerarGrafico } from "./grafico.ts";
import { servir, PORTA_PADRAO } from "./servidor.ts";

export const VERSAO = "1.0.0";
const PASTAS_IGNORADAS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  "vendor",
  "__pycache__",
  ".venv",
]);
const LIMITE_ARQUIVO = 2 * 1024 * 1024;

const AJUDA = `ARA 468 · Consulta ${VERSAO}
Pergunte só o que vai usar.

Auditor local de GraphQL (TypeScript no Node 22+, zero dependências):
lê schema SDL (.graphql/.gql), documentos de operação e resolvers
locais, e aponta lista sem paginação, deprecado ainda consultado,
fragmento cíclico ou morto, campo que o schema não tem, query
profunda/complexa e sinal textual de N+1. Nada sai da máquina e o
código auditado nunca é executado.

Uso:
  bin/ara468 demo              audita a loja de exemplo embutida
  bin/ara468 scan <pasta>      audita os arquivos da pasta (recursivo)
  bin/ara468 scan <pasta> --json
                               relatório completo em JSON
  bin/ara468 serve [porta]     labirinto web em 127.0.0.1:${PORTA_PADRAO}
  bin/ara468 grafico           imprime assets/grafico.svg no stdout
  bin/ara468 help              esta ajuda

O scan sai com código 1 quando há achado de severidade alta.
`;

function coletar(caminho: string): ArquivoFonte[] {
  const raiz = resolve(caminho);
  const fontes: ArquivoFonte[] = [];
  const visitar = (atual: string): void => {
    const info = statSync(atual);
    if (info.isDirectory()) {
      for (const nome of readdirSync(atual).sort()) {
        if (PASTAS_IGNORADAS.has(nome)) continue;
        visitar(join(atual, nome));
      }
      return;
    }
    if (!extensaoSuportada(atual) || info.size > LIMITE_ARQUIVO) return;
    fontes.push({
      caminho: relative(process.cwd(), atual) || atual,
      conteudo: readFileSync(atual, "utf-8"),
    });
  };
  visitar(raiz);
  return fontes;
}

export function formatarRelatorio(rel: Relatorio, titulo: string): string {
  const r = rel.resumo;
  const linhas: string[] = [];
  linhas.push(`ARA 468 · Consulta — ${titulo}`);
  linhas.push("Pergunte só o que vai usar.");
  linhas.push("");
  linhas.push(
    `Inventário: ${r.tipos} tipos, ${r.campos} campos, ${r.argumentos} argumentos, ` +
      `${r.diretivas} diretivas, ${r.operacoes} operações, ${r.fragmentos} fragmentos ` +
      `em ${r.arquivos} arquivos.`,
  );
  linhas.push(
    `Profundidade máxima ${r.profundidadeMaxima}, complexidade máxima ${r.complexidadeMaxima}.`,
  );
  linhas.push("");
  linhas.push("Operações:");
  for (const op of rel.operacoes) {
    linhas.push(
      `  ${op.especie} ${op.nome} — profundidade ${op.profundidade}, ` +
        `complexidade ${op.complexidade}, ${op.campos} campos (${op.arquivo}:${op.linha})`,
    );
  }
  linhas.push("");
  linhas.push(
    `Achados: ${r.achados} (alto ${r.altos}, médio ${r.medios}, baixo ${r.baixos}) — nota ${r.nota}/100`,
  );
  for (const a of rel.achados) {
    linhas.push(`  [${a.severidade}] ${a.regra} ${a.arquivo}:${a.linha}`);
    linhas.push(`      ${a.mensagem}`);
    linhas.push(`      → ${a.sugestao}`);
  }
  if (r.achados === 0) {
    linhas.push("  Nenhum achado: o fio atravessa o labirinto sem tropeçar.");
  }
  return linhas.join("\n") + "\n";
}

export function principal(argv: string[]): number {
  const [comando, ...resto] = argv;
  if (!comando || comando === "help" || comando === "--help" || comando === "-h") {
    process.stdout.write(AJUDA);
    return 0;
  }
  if (comando === "--version" || comando === "version") {
    console.log(`ara468-consulta ${VERSAO}`);
    return 0;
  }
  if (comando === "demo") {
    const rel = analisarArquivos(FONTES_EXEMPLO);
    if (resto.includes("--json")) {
      console.log(JSON.stringify(rel, null, 2));
    } else {
      process.stdout.write(formatarRelatorio(rel, "loja de exemplo"));
    }
    return 0;
  }
  if (comando === "grafico") {
    process.stdout.write(gerarGrafico());
    return 0;
  }
  if (comando === "serve") {
    const porta = resto[0] ? Number(resto[0]) : PORTA_PADRAO;
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
      console.error(`porta inválida: ${resto[0]}`);
      return 2;
    }
    servir(porta);
    return 0;
  }
  if (comando === "scan") {
    const alvo = resto.find((a) => !a.startsWith("--"));
    if (!alvo) {
      console.error("uso: bin/ara468 scan <pasta> [--json]");
      return 2;
    }
    let fontes: ArquivoFonte[];
    try {
      fontes = coletar(alvo);
    } catch {
      console.error(`não consegui ler: ${alvo}`);
      return 2;
    }
    if (fontes.length === 0) {
      console.error(`nenhum .graphql/.gql ou resolver encontrado em ${alvo}`);
      return 2;
    }
    const rel = analisarArquivos(fontes);
    if (resto.includes("--json")) {
      console.log(JSON.stringify(rel, null, 2));
    } else {
      process.stdout.write(formatarRelatorio(rel, alvo));
    }
    return rel.resumo.altos > 0 ? 1 : 0;
  }
  console.error(`comando desconhecido: ${comando}\n`);
  process.stdout.write(AJUDA);
  return 2;
}

const executadoDireto =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (executadoDireto) {
  process.exitCode = principal(process.argv.slice(2));
}
