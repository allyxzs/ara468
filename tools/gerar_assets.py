#!/usr/bin/env python3
"""Gera assets/demo.gif e assets/print.png (820x460) do ARA 468 Consulta.

A cena é o labirinto de cerca viva visto de cima, desenhado com PIL a
partir dos valores reais da demo (lidos de `bin/ara468 demo --json`).
O GIF desenrola o fio vermelho de lã pelas clareiras.
"""

import json
import math
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
LARGURA, ALTURA = 820, 460

CEU_TOPO = (240, 168, 104)
CEU_BASE = (247, 227, 194)
CASCALHO = (232, 220, 192)
SEBE = (60, 112, 66)
FOLHA = (46, 93, 51)
FIO = (192, 57, 43)
TINTA = (44, 36, 24)
MADEIRA = (138, 97, 60)
FONTE_AGUA = (207, 227, 234)
ANEL_AGUA = (143, 180, 196)


def fonte(tamanho: int, negrito: bool = False) -> ImageFont.FreeTypeFont:
    nome = "DejaVuSans-Bold.ttf" if negrito else "DejaVuSans.ttf"
    caminho = Path("/usr/share/fonts/truetype/dejavu") / nome
    if caminho.exists():
        return ImageFont.truetype(str(caminho), tamanho)
    return ImageFont.load_default()


def valores_demo() -> dict:
    saida = subprocess.run(
        [str(RAIZ / "bin" / "ara468"), "demo", "--json"],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(saida.stdout)


SEBES = [
    (30, 120, 300, 26), (30, 120, 26, 150), (140, 205, 190, 26),
    (304, 120, 26, 110), (140, 205, 26, 95), (30, 330, 240, 26),
    (400, 120, 280, 26), (654, 120, 26, 150), (510, 205, 170, 26),
    (510, 205, 26, 95), (400, 330, 280, 26), (400, 205, 26, 70),
]

CLAREIRAS = [
    ("Query", 105, 175), ("Produto", 235, 160), ("Cliente", 105, 280),
    ("Pedido", 235, 280), ("Mutation", 465, 170), ("Categoria", 595, 165),
    ("Fragmentos", 465, 285), ("Resolvers", 595, 285),
]

FIO_PONTOS = [
    (30, 400), (105, 400), (105, 280), (235, 280), (235, 160),
    (370, 160), (465, 170), (595, 165), (595, 285), (700, 285), (700, 400),
]


def comprimento(pontos):
    total = 0.0
    trechos = []
    for a, b in zip(pontos, pontos[1:]):
        d = math.dist(a, b)
        trechos.append(d)
        total += d
    return total, trechos


def fio_ate(pontos, fracao):
    total, trechos = comprimento(pontos)
    alvo = total * fracao
    parcial = [pontos[0]]
    for (a, b), d in zip(zip(pontos, pontos[1:]), trechos):
        if alvo >= d:
            parcial.append(b)
            alvo -= d
        else:
            t = alvo / d if d else 0
            parcial.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            break
    return parcial


def desenhar(dados: dict, fracao_fio: float) -> Image.Image:
    img = Image.new("RGB", (LARGURA, ALTURA), CASCALHO)
    d = ImageDraw.Draw(img)
    # céu de fim de tarde
    for y in range(96):
        t = y / 96
        cor = tuple(int(CEU_TOPO[i] + (CEU_BASE[i] - CEU_TOPO[i]) * t) for i in range(3))
        d.line([(0, y), (LARGURA, y)], fill=cor)
    d.ellipse([688, 14, 748, 74], fill=(250, 205, 120), outline=(240, 168, 104), width=3)
    d.text((36, 22), "ARA 468 · Consulta", font=fonte(34, True), fill=TINTA)
    d.text((38, 62), "Pergunte só o que vai usar", font=fonte(18), fill=(90, 64, 40))
    # cascalho com textura leve
    for x in range(0, LARGURA, 26):
        for y in range(110, ALTURA, 26):
            d.ellipse([x + 8, y + 8, x + 12, y + 12], fill=(218, 203, 168))
    # sebes com folhagem
    for x, y, w, h in SEBES:
        d.rounded_rectangle([x, y, x + w, y + h], radius=13, fill=SEBE)
        fx = x + 12
        while fx < x + w - 4:
            fy = y + 9
            while fy < y + h - 2:
                d.ellipse([fx - 7, fy - 7, fx + 7, fy + 7], fill=FOLHA)
                fy += 16
            fx += 22
    # placas de madeira
    for texto, x, y in [("Query →", 368, 250), ("← Mutation", 368, 368)]:
        d.rectangle([x - 3, y + 10, x + 3, y + 30], fill=(109, 76, 47))
        d.rounded_rectangle([x - 56, y - 13, x + 56, y + 11], radius=3, fill=MADEIRA)
        d.text((x, y - 1), texto, font=fonte(13, True), fill=(253, 246, 227), anchor="mm")
    # fio vermelho de lã
    parcial = fio_ate(FIO_PONTOS, fracao_fio)
    if len(parcial) > 1:
        d.line(parcial, fill=FIO, width=4, joint="curve")
    d.ellipse([22, 392, 38, 408], fill=FIO)
    ponta = parcial[-1]
    d.ellipse([ponta[0] - 7, ponta[1] - 7, ponta[0] + 7, ponta[1] + 7], fill=FIO)
    # clareiras com fonte e selo de achados
    por_tipo = {}
    for achado in dados["achados"]:
        por_tipo[achado["tipo"]] = por_tipo.get(achado["tipo"], 0) + 1
    selos = {
        "Query": por_tipo.get("Query", 0),
        "Produto": por_tipo.get("Produto", 0),
        "Cliente": por_tipo.get("Cliente", 0),
        "Pedido": por_tipo.get("Pedido", 0),
        "Mutation": por_tipo.get("Mutation", 0),
        "Categoria": por_tipo.get("Categoria", 0),
        "Fragmentos": sum(1 for a in dados["achados"] if a["regra"].startswith("fragmento")),
        "Resolvers": por_tipo.get("(resolver)", 0),
    }
    for nome, x, y in CLAREIRAS:
        d.ellipse([x - 42, y - 42, x + 42, y + 42], fill=CASCALHO)
        d.ellipse([x - 17, y - 24, x + 17, y + 10], fill=FONTE_AGUA, outline=ANEL_AGUA, width=3)
        d.ellipse([x - 5, y - 12, x + 5, y - 2], fill=ANEL_AGUA)
        d.text((x, y + 24), nome, font=fonte(14, True), fill=TINTA, anchor="mm")
        n = selos.get(nome, 0)
        if n:
            d.ellipse([x + 22, y - 44, x + 46, y - 20], fill=FIO)
            d.text((x + 34, y - 32), str(n), font=fonte(14, True), fill=(255, 255, 255), anchor="mm")
    # painel de valores reais da demo
    r = dados["resumo"]
    d.rounded_rectangle([36, 408, 784, 448], radius=6, fill=(253, 246, 227), outline=(201, 177, 131), width=2)
    texto = (
        f"nota {r['nota']}/100 · {r['tipos']} tipos · profundidade {r['profundidadeMaxima']} · "
        f"complexidade {r['complexidadeMaxima']} · "
        f"{r['achados']} achados"
    )
    d.text((410, 428), texto, font=fonte(15, True), fill=TINTA, anchor="mm")
    return img


def main() -> None:
    dados = valores_demo()
    assets = RAIZ / "assets"
    assets.mkdir(exist_ok=True)
    quadros = [desenhar(dados, i / 23) for i in range(24)]
    quadros += [quadros[-1]] * 6
    quadros[0].save(
        assets / "demo.gif",
        save_all=True,
        append_images=quadros[1:],
        duration=110,
        loop=0,
    )
    desenhar(dados, 1.0).save(assets / "print.png")
    print("assets/demo.gif e assets/print.png gerados (820x460)")


if __name__ == "__main__":
    main()
