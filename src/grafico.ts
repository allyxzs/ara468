// grafico.ts — SVG determinístico do ARA 468 Consulta.
// Labirinto de cerca viva visto de cima, fio vermelho de lã e barras
// de achados por severidade, gerado dos valores reais da demo.

import { analisarArquivos } from "./analisador.ts";
import { FONTES_EXEMPLO } from "./exemplo.ts";

function escapar(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function gerarGrafico(): string {
  const rel = analisarArquivos(FONTES_EXEMPLO);
  const r = rel.resumo;
  const barras: [string, number, string][] = [
    ["alto", r.altos, "#b3392e"],
    ["médio", r.medios, "#d98a2b"],
    ["baixo", r.baixos, "#7a9a4d"],
  ];
  const maximo = Math.max(1, ...barras.map((b) => b[1]));
  const linhasBarras = barras
    .map(([rotulo, valor, cor], i) => {
      const y = 318 + i * 34;
      const largura = Math.round((valor / maximo) * 300);
      return [
        `  <text x="70" y="${y + 15}" class="rotulo">${escapar(rotulo)}</text>`,
        `  <rect x="140" y="${y}" width="${largura}" height="20" rx="3" fill="${cor}"/>`,
        `  <text x="${150 + largura}" y="${y + 15}" class="valor">${valor}</text>`,
      ].join("\n");
    })
    .join("\n");

  // Sebes do labirinto: retângulos verdes com folhagem em círculos.
  const sebes: [number, number, number, number][] = [
    [60, 96, 300, 26], [60, 96, 26, 150], [160, 150, 200, 26],
    [334, 96, 26, 120], [160, 150, 26, 96], [60, 246, 220, 26],
    [420, 96, 300, 26], [694, 96, 26, 150], [520, 150, 200, 26],
    [520, 150, 26, 96], [420, 246, 300, 26], [420, 150, 26, 60],
  ];
  const desenhoSebes = sebes
    .map(([x, y, w, h]) => {
      const folhas: string[] = [];
      for (let fx = x + 10; fx < x + w; fx += 22) {
        for (let fy = y + 8; fy < y + h; fy += 16) {
          folhas.push(`<circle cx="${fx}" cy="${fy}" r="7" fill="#2e5d33" opacity="0.55"/>`);
        }
      }
      return `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#3c7042"/>\n  ${folhas.join("")}`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="460" viewBox="0 0 820 460" role="img" aria-label="ARA 468 Consulta: labirinto de cerca viva com ${r.achados} achados e nota ${r.nota} de 100">
  <defs>
    <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f2b879"/>
      <stop offset="1" stop-color="#f7e3c2"/>
    </linearGradient>
  </defs>
  <style>
    .titulo { font: 700 30px Georgia, 'Times New Roman', serif; fill: #2c2418; }
    .subtitulo { font: 16px Georgia, serif; fill: #5a4a33; }
    .rotulo { font: 600 15px Georgia, serif; fill: #2c2418; }
    .valor { font: 700 15px Georgia, serif; fill: #2c2418; }
    .nota { font: 700 44px Georgia, serif; fill: #b3392e; }
  </style>
  <rect width="820" height="460" fill="url(#ceu)"/>
  <rect y="84" width="820" height="376" fill="#e8dcc0"/>
  <text x="60" y="44" class="titulo">ARA 468 · Consulta</text>
  <text x="60" y="70" class="subtitulo">Pergunte só o que vai usar — ${r.tipos} tipos, ${r.campos} campos, ${r.operacoes} operações, profundidade ${r.profundidadeMaxima}</text>
${desenhoSebes}
  <circle cx="250" cy="200" r="26" fill="#cfe3ea" stroke="#8fb4c4" stroke-width="4"/>
  <circle cx="610" cy="200" r="26" fill="#cfe3ea" stroke="#8fb4c4" stroke-width="4"/>
  <polyline points="86,286 250,286 250,200 390,200 390,140 610,140 610,200 700,200" fill="none" stroke="#c0392b" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 0"/>
  <circle cx="86" cy="286" r="8" fill="#c0392b"/>
  <circle cx="700" cy="200" r="8" fill="#c0392b"/>
${linhasBarras}
  <text x="600" y="352" class="nota">${r.nota}/100</text>
  <text x="600" y="378" class="subtitulo">${r.achados} achados na loja de exemplo</text>
  <text x="600" y="402" class="subtitulo">complexidade máxima ${r.complexidadeMaxima}</text>
</svg>
`;
}
