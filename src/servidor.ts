// servidor.ts — HTTP local do ARA 468 Consulta, só em 127.0.0.1.
// API JSON: GET /api/saude, GET /api/demo, POST /api/scan.
// Erros em JSON com 400 (pedido inválido), 404 (rota desconhecida)
// e 405 (método errado em rota conhecida). Nada é gravado em disco.

import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { analisarArquivos, extensaoSuportada } from "./analisador.ts";
import type { ArquivoFonte } from "./analisador.ts";
import { FONTES_EXEMPLO } from "./exemplo.ts";
import { PAGINA } from "./pagina.ts";

export const PORTA_PADRAO = 4680;
export const LIMITE_CORPO = 1024 * 1024;
export const LIMITE_ARQUIVOS = 200;

function responderJson(res: ServerResponse, status: number, dados: unknown): void {
  const corpo = JSON.stringify(dados);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(corpo),
    "Cache-Control": "no-store",
  });
  res.end(corpo);
}

function responderErro(res: ServerResponse, status: number, mensagem: string): void {
  responderJson(res, status, { erro: mensagem });
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    req.on("data", (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CORPO) {
        reject(new Error("corpo maior que 1 MiB"));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf-8")));
    req.on("error", reject);
  });
}

function validarArquivos(dados: unknown): ArquivoFonte[] | string {
  if (typeof dados !== "object" || dados === null) {
    return "esperado um objeto JSON com a lista 'arquivos'";
  }
  const arquivos = (dados as { arquivos?: unknown }).arquivos;
  if (!Array.isArray(arquivos) || arquivos.length === 0) {
    return "'arquivos' deve ser uma lista com pelo menos um arquivo";
  }
  if (arquivos.length > LIMITE_ARQUIVOS) {
    return `no máximo ${LIMITE_ARQUIVOS} arquivos por passagem pelo labirinto`;
  }
  const fontes: ArquivoFonte[] = [];
  for (const item of arquivos) {
    if (typeof item !== "object" || item === null) {
      return "cada arquivo precisa de 'caminho' e 'conteudo'";
    }
    const { caminho, conteudo } = item as { caminho?: unknown; conteudo?: unknown };
    if (typeof caminho !== "string" || typeof conteudo !== "string") {
      return "cada arquivo precisa de 'caminho' e 'conteudo' em texto";
    }
    if (!extensaoSuportada(caminho)) {
      return `extensão não suportada: ${caminho} (use .graphql/.gql ou um resolver .ts/.js/.py/.go/.rb/.java)`;
    }
    fontes.push({ caminho, conteudo });
  }
  return fontes;
}

export function criarServidor(): Server {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const rota = url.pathname;
    const metodo = req.method ?? "GET";

    if (rota === "/") {
      if (metodo !== "GET") return responderErro(res, 405, "método não permitido em /");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": Buffer.byteLength(PAGINA),
        "Cache-Control": "no-store",
      });
      res.end(PAGINA);
      return;
    }
    if (rota === "/api/saude") {
      if (metodo !== "GET") return responderErro(res, 405, "método não permitido em /api/saude");
      return responderJson(res, 200, { ok: true, agente: "ara468-consulta", porta: PORTA_PADRAO });
    }
    if (rota === "/api/demo") {
      if (metodo !== "GET") return responderErro(res, 405, "método não permitido em /api/demo");
      return responderJson(res, 200, analisarArquivos(FONTES_EXEMPLO));
    }
    if (rota === "/api/scan") {
      if (metodo !== "POST") return responderErro(res, 405, "método não permitido em /api/scan");
      let texto: string;
      try {
        texto = await lerCorpo(req);
      } catch (e) {
        return responderErro(res, 400, e instanceof Error ? e.message : "corpo inválido");
      }
      let dados: unknown;
      try {
        dados = JSON.parse(texto);
      } catch {
        return responderErro(res, 400, "JSON inválido no corpo do pedido");
      }
      const fontes = validarArquivos(dados);
      if (typeof fontes === "string") return responderErro(res, 400, fontes);
      return responderJson(res, 200, analisarArquivos(fontes));
    }
    return responderErro(res, 404, `rota desconhecida: ${rota}`);
  });
}

export function servir(porta: number = PORTA_PADRAO): Server {
  const servidor = criarServidor();
  servidor.listen(porta, "127.0.0.1", () => {
    console.log(`ARA 468 Consulta no labirinto: http://127.0.0.1:${porta}/ (só nesta máquina)`);
  });
  return servidor;
}
