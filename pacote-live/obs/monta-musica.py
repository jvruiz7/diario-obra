#!/usr/bin/env python3
"""Gera o cartão "tocando agora" (um arquivo só, com a fonte dentro) nas versões A e B, nos modos fixo e jogo.

  python3 monta-musica.py --fonte archivo.woff2 --saida pasta     grava pasta/A/cenas/musica.html, musica-jogo.html e o mesmo em B
A fonte é a mesma do chat. O cartão lê pasta/musica/agora.js, escrito pelo musica.ps1 no computador de quem transmite.
"""
import argparse, base64, pathlib

p = argparse.ArgumentParser()
p.add_argument('--fonte', required=True)
p.add_argument('--saida', default='.')
a = p.parse_args()
modelo = (pathlib.Path(__file__).parent / 'musica.modelo.html').read_text('utf-8').replace('@@FONTE@@', base64.b64encode(pathlib.Path(a.fonte).read_bytes()).decode())
for estilo in 'AB':
    d = pathlib.Path(a.saida) / estilo / 'cenas'
    d.mkdir(parents=True, exist_ok=True)
    for modo, nome in (('fixo', 'musica'), ('jogo', 'musica-jogo')):
        (d / f'{nome}.html').write_text(modelo.replace('@@ESTILO@@', estilo).replace('@@MODO@@', modo), 'utf-8')
