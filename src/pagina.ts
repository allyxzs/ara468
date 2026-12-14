// pagina.ts — labirinto de cerca viva do ARA 468 Consulta.
// Página única, 100% offline: sem CDN, sem fontes externas.
// Cada tipo do schema é uma clareira com fonte; a query mais profunda
// é o fio vermelho de lã que se desenha pelo labirinto.

export const PAGINA = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARA 468 · Consulta — labirinto de cerca viva</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: Georgia, "Times New Roman", serif;
    color: #2c2418;
    background: linear-gradient(#f0a868 0, #f6cf9a 120px, #e8dcc0 121px, #e2d2ae 100%);
    min-height: 100vh;
  }
  header { padding: 26px 28px 8px; }
  h1 { margin: 0; font-size: 34px; letter-spacing: .5px; }
  h1 .novelo { color: #b3392e; }
  .slogan { margin: 4px 0 0; font-style: italic; color: #5a4028; font-size: 17px; }
  .resumo {
    display: flex; flex-wrap: wrap; gap: 10px 22px;
    margin: 14px 28px 4px; font-size: 15px;
  }
  .resumo b { font-size: 20px; }
  .nota { color: #b3392e; }
  main { display: grid; grid-template-columns: minmax(0, 7fr) minmax(300px, 5fr); gap: 18px; padding: 14px 28px 30px; }
  @media (max-width: 900px) { main { grid-template-columns: 1fr; } }
  .quadro {
    background: #e8dcc0;
    border: 6px solid #6d4c2f;
    border-radius: 4px;
    box-shadow: 0 6px 0 rgba(70, 48, 24, .35), inset 0 0 60px rgba(140, 110, 60, .25);
    padding: 10px;
  }
  .quadro h2, .painel h2 { margin: 4px 6px 10px; font-size: 19px; }
  svg#labirinto { width: 100%; height: auto; display: block; }
  .sebe { fill: #3c7042; }
  .folha { fill: #2e5d33; opacity: .55; }
  .cascalho { fill: #e8dcc0; }
  .clareira { cursor: pointer; }
  .clareira circle.fonte { fill: #cfe3ea; stroke: #8fb4c4; stroke-width: 3; }
  .clareira circle.anel { fill: none; stroke: transparent; stroke-width: 3; }
  .clareira.selecionada circle.anel { stroke: #b3392e; stroke-dasharray: 5 4; }
  .clareira text { font: 600 12px Georgia, serif; fill: #2c2418; text-anchor: middle; }
  .clareira .selo { font: 700 11px Georgia, serif; fill: #fff; }
  #fio { fill: none; stroke: #c0392b; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
  .placa { fill: #8a613c; stroke: #6d4c2f; }
  .placa-texto { font: 600 11px Georgia, serif; fill: #fdf6e3; text-anchor: middle; }
  .painel {
    background: #fdf6e3;
    border: 2px solid #c9b183;
    border-radius: 3px;
    box-shadow: 3px 4px 0 rgba(70, 48, 24, .25);
    padding: 12px 16px;
    background-image: repeating-linear-gradient(#fdf6e3 0 27px, #efe2c4 27px 28px);
  }
  .filtros { display: flex; gap: 8px; flex-wrap: wrap; margin: 0 0 10px; }
  button {
    font-family: inherit; font-size: 14px; cursor: pointer;
    background: #8a613c; color: #fdf6e3; border: 2px solid #6d4c2f;
    border-radius: 3px; padding: 5px 12px;
    box-shadow: 0 3px 0 #6d4c2f;
  }
  button:active { transform: translateY(2px); box-shadow: 0 1px 0 #6d4c2f; }
  button.ativo { background: #b3392e; border-color: #8c2b21; box-shadow: 0 3px 0 #8c2b21; }
  ul.achados { list-style: none; margin: 0; padding: 0; max-height: 520px; overflow: auto; }
  ul.achados li { padding: 8px 4px; border-bottom: 1px dashed #c9b183; font-size: 14.5px; line-height: 1.45; }
  .carimbo {
    display: inline-block; transform: rotate(-2deg);
    border: 2px solid currentColor; border-radius: 3px;
    padding: 0 6px; font-size: 11.5px; font-weight: 700;
    letter-spacing: 1px; text-transform: uppercase; margin-right: 6px;
  }
  .alto { color: #b3392e; } .medio { color: #b96f14; } .baixo { color: #5d7d36; }
  .onde { color: #7a6547; font-size: 13px; }
  .sugestao { color: #5a4a33; font-style: italic; }
  textarea {
    width: 100%; min-height: 130px; resize: vertical;
    font-family: "Courier New", monospace; font-size: 13px;
    background: #fffdf4; border: 2px solid #c9b183; border-radius: 3px; padding: 8px;
  }
  .operacoes { font-size: 14.5px; line-height: 1.7; margin: 0; padding-left: 18px; }
  footer { padding: 0 28px 26px; color: #5a4028; font-size: 14px; font-style: italic; }
</style>
</head>
<body>
<header>
  <h1>ARA 468 · Consulta <span class="novelo">🧶</span></h1>
  <p class="slogan">Pergunte só o que vai usar — auditor local de GraphQL, sem mandar o schema pra nuvem.</p>
</header>
<div class="resumo" id="resumo">Entrando no labirinto…</div>
<main>
  <section class="quadro">
    <h2>O labirinto: cada tipo é uma clareira, o fio é a query mais profunda</h2>
    <svg id="labirinto" viewBox="0 0 760 520" role="img" aria-label="Labirinto de cerca viva com clareiras por tipo"></svg>
    <p style="margin:8px 6px 2px;font-size:14px;color:#5a4028">
      Clique numa clareira para ver só os achados daquele tipo. O número no selo
      vermelho é quantos achados moram ali.
    </p>
  </section>
  <section class="painel">
    <h2 id="titulo-achados">Achados</h2>
    <div class="filtros">
      <button data-filtro="todas" class="ativo">todas</button>
      <button data-filtro="alto">alto</button>
      <button data-filtro="medio">médio</button>
      <button data-filtro="baixo">baixo</button>
      <button id="refio">desenrolar o fio de novo</button>
    </div>
    <ul class="achados" id="achados"></ul>
    <h2 style="margin-top:18px">Operações medidas</h2>
    <ul class="operacoes" id="operacoes"></ul>
    <h2 style="margin-top:18px">Cole um schema ou query para auditar</h2>
    <textarea id="colado" spellcheck="false" placeholder="type Query { produtos: [Produto!]! }"></textarea>
    <p><button id="auditar">auditar o trecho</button>
    <button id="voltar-demo">voltar à loja de exemplo</button></p>
    <p id="erro" style="color:#b3392e"></p>
  </section>
</main>
<footer>Tudo roda em 127.0.0.1:4680, nesta máquina. O fio de lã não sai do jardim.</footer>
<script>
"use strict";
let relatorio = null;
let filtroSeveridade = "todas";
let tipoSelecionado = "";

const SEBES = [
  [30,40,320,30],[30,40,30,190],[140,140,210,30],[320,40,30,140],
  [140,140,30,120],[30,300,260,30],[430,40,300,30],[700,40,30,190],
  [540,140,190,30],[540,140,30,120],[430,300,300,30],[430,140,30,90],
  [30,420,700,30],[250,340,30,80],[470,340,30,80]
];

function escapar(s) {
  return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

function posicoes(n) {
  const cols = Math.max(2, Math.ceil(Math.sqrt(n * 1.6)));
  const pos = [];
  for (let i = 0; i < n; i++) {
    const col = i % cols, lin = Math.floor(i / cols);
    const linhas = Math.ceil(n / cols);
    pos.push([
      90 + col * (580 / Math.max(1, cols - 1 || 1)),
      105 + lin * (300 / Math.max(1, linhas - 1 || 1))
    ]);
  }
  return pos;
}

function desenharLabirinto() {
  const svg = document.getElementById("labirinto");
  const tipos = relatorio.tipos;
  const pos = posicoes(tipos.length);
  const porTipo = {};
  for (const a of relatorio.achados) porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1;
  let desenho = "";
  for (const [x,y,w,h] of SEBES) {
    desenho += '<rect class="sebe" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="14"/>';
    for (let fx = x + 12; fx < x + w; fx += 24)
      for (let fy = y + 10; fy < y + h; fy += 18)
        desenho += '<circle class="folha" cx="'+fx+'" cy="'+fy+'" r="8"/>';
  }
  // placas de madeira nas encruzilhadas
  const placas = [["Query →", 385, 95], ["← Mutation", 385, 275], ["fragmentos", 385, 395]];
  for (const [texto, x, y] of placas) {
    desenho += '<g><rect class="placa" x="'+(x-52)+'" y="'+(y-13)+'" width="104" height="24" rx="3"/>'
      + '<rect x="'+(x-3)+'" y="'+(y+11)+'" width="6" height="18" fill="#6d4c2f"/>'
      + '<text class="placa-texto" x="'+x+'" y="'+(y+4)+'">'+texto+'</text></g>';
  }
  // fio vermelho: visita as clareiras na ordem dos tipos, zigue-zague
  const pontos = pos.map(p => p[0].toFixed(0) + "," + p[1].toFixed(0)).join(" ");
  desenho += '<polyline id="fio" points="30,470 ' + pontos + ' 730,470"/>';
  tipos.forEach((tipo, i) => {
    const [x, y] = pos[i];
    const n = porTipo[tipo.nome] || 0;
    desenho += '<g class="clareira' + (tipoSelecionado === tipo.nome ? " selecionada" : "")
      + '" data-tipo="' + escapar(tipo.nome) + '" tabindex="0" role="button" aria-label="Tipo ' + escapar(tipo.nome) + '">'
      + '<circle class="cascalho" cx="'+x+'" cy="'+y+'" r="40"/>'
      + '<circle class="anel" cx="'+x+'" cy="'+y+'" r="40"/>'
      + '<circle class="fonte" cx="'+x+'" cy="'+(y-6)+'" r="15"/>'
      + '<circle cx="'+x+'" cy="'+(y-6)+'" r="5" fill="#8fb4c4"/>'
      + '<text x="'+x+'" y="'+(y+26)+'">'+escapar(tipo.nome)+'</text>'
      + (n ? '<circle cx="'+(x+30)+'" cy="'+(y-30)+'" r="11" fill="#b3392e"/>'
           + '<text class="selo" x="'+(x+30)+'" y="'+(y-26)+'">'+n+'</text>' : "")
      + '</g>';
  });
  svg.innerHTML = desenho;
  for (const g of svg.querySelectorAll(".clareira")) {
    const escolher = () => {
      tipoSelecionado = tipoSelecionado === g.dataset.tipo ? "" : g.dataset.tipo;
      desenharLabirinto();
      desenharAchados();
      desenrolarFio();
    };
    g.addEventListener("click", escolher);
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") escolher(); });
  }
  desenrolarFio();
}

function desenrolarFio() {
  const fio = document.getElementById("fio");
  if (!fio || !relatorio) return;
  const comprimento = fio.getTotalLength();
  const duracao = Math.max(600, relatorio.resumo.profundidadeMaxima * 260);
  fio.style.transition = "none";
  fio.style.strokeDasharray = comprimento;
  fio.style.strokeDashoffset = comprimento;
  requestAnimationFrame(() => {
    fio.style.transition = "stroke-dashoffset " + duracao + "ms linear";
    fio.style.strokeDashoffset = "0";
  });
}

function desenharAchados() {
  const lista = document.getElementById("achados");
  const titulo = document.getElementById("titulo-achados");
  const filtrados = relatorio.achados.filter(a =>
    (filtroSeveridade === "todas" || a.severidade === filtroSeveridade) &&
    (!tipoSelecionado || a.tipo === tipoSelecionado));
  titulo.textContent = "Achados" + (tipoSelecionado ? " em " + tipoSelecionado : "")
    + " (" + filtrados.length + ")";
  lista.innerHTML = filtrados.length ? filtrados.map(a =>
    "<li><span class='carimbo " + a.severidade + "'>" + a.severidade + "</span>"
    + "<b>" + escapar(a.regra) + "</b> " + escapar(a.mensagem)
    + "<br><span class='onde'>" + escapar(a.arquivo) + ":" + a.linha + "</span>"
    + "<br><span class='sugestao'>→ " + escapar(a.sugestao) + "</span></li>"
  ).join("") : "<li>Nenhum achado aqui: esta clareira está limpa.</li>";
}

function desenharTudo() {
  const r = relatorio.resumo;
  document.getElementById("resumo").innerHTML =
    "<span>nota <b class='nota'>" + r.nota + "/100</b></span>"
    + "<span><b>" + r.tipos + "</b> tipos</span>"
    + "<span><b>" + r.campos + "</b> campos</span>"
    + "<span><b>" + r.operacoes + "</b> operações</span>"
    + "<span>profundidade <b>" + r.profundidadeMaxima + "</b></span>"
    + "<span>complexidade <b>" + r.complexidadeMaxima + "</b></span>"
    + "<span>achados <b>" + r.achados + "</b> (alto " + r.altos
    + ", médio " + r.medios + ", baixo " + r.baixos + ")</span>";
  document.getElementById("operacoes").innerHTML = relatorio.operacoes.map(op =>
    "<li>" + escapar(op.especie) + " <b>" + escapar(op.nome) + "</b> — profundidade "
    + op.profundidade + ", complexidade " + op.complexidade + ", " + op.campos + " campos</li>"
  ).join("") || "<li>nenhuma operação no trecho</li>";
  desenharLabirinto();
  desenharAchados();
}

async function carregarDemo() {
  const resposta = await fetch("/api/demo");
  relatorio = await resposta.json();
  tipoSelecionado = "";
  desenharTudo();
}

for (const botao of document.querySelectorAll("[data-filtro]")) {
  botao.addEventListener("click", () => {
    filtroSeveridade = botao.dataset.filtro;
    for (const b of document.querySelectorAll("[data-filtro]")) b.classList.toggle("ativo", b === botao);
    desenharAchados();
  });
}
document.getElementById("refio").addEventListener("click", desenrolarFio);
document.getElementById("voltar-demo").addEventListener("click", carregarDemo);
document.getElementById("auditar").addEventListener("click", async () => {
  const conteudo = document.getElementById("colado").value;
  const erro = document.getElementById("erro");
  erro.textContent = "";
  if (!conteudo.trim()) { erro.textContent = "Cole um schema ou uma query primeiro."; return; }
  const resposta = await fetch("/api/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arquivos: [{ caminho: "colado.graphql", conteudo }] })
  });
  const dados = await resposta.json();
  if (!resposta.ok) { erro.textContent = dados.erro || "não consegui auditar"; return; }
  relatorio = dados;
  tipoSelecionado = "";
  desenharTudo();
});

carregarDemo();
</script>
</body>
</html>
`;
