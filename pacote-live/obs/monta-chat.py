#!/usr/bin/env python3
"""Gera o chat da live (um arquivo só, com a fonte dentro) nas versões A e B.

  python3 monta-chat.py --canal seucanal --fonte archivo.woff2 --saida pasta
A fonte é a Archivo variável (npm: @fontsource-variable/archivo, arquivo archivo-latin-standard-normal.woff2, licença OFL).
"""
import argparse, base64, pathlib

p = argparse.ArgumentParser()
p.add_argument('--canal', default='seucanal')
p.add_argument('--sala', default='null', help='número da sala de chat')
p.add_argument('--chave', default='34bf7a0ff419a2a775b9')
p.add_argument('--fonte', required=True)
p.add_argument('--saida', default='.')
a = p.parse_args()
modelo = (pathlib.Path(__file__).parent / 'chat.modelo.html').read_text('utf-8')
fonte = base64.b64encode(pathlib.Path(a.fonte).read_bytes()).decode()
for estilo in 'AB':
    t = modelo
    for k, v in dict(FONTE=fonte, ESTILO=estilo, CANAL=a.canal, SALA=a.sala, CHAVE=a.chave).items():
        t = t.replace(f'@@{k}@@', v)
    (pathlib.Path(a.saida) / f'chat-{estilo}.html').write_text(t, 'utf-8')
