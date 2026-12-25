#!/usr/bin/env python3
"""Gera o chat da live (um arquivo só, com a fonte e as imagens dentro) nas versões A e B.

  python3 monta-chat.py --canal seucanal --fonte archivo.woff2 --saida pasta
A fonte é a Archivo variável (npm: @fontsource-variable/archivo, arquivo archivo-latin-standard-normal.woff2, licença OFL).
As imagens são opcionais: sem elas, cada pessoa aparece com a inicial do nome.
"""
import argparse, base64, json, pathlib, re

p = argparse.ArgumentParser()
p.add_argument('--canal', default='seucanal')
p.add_argument('--sala', default='null', help='número da sala de chat')
p.add_argument('--id-canal', default='null', help='número do canal, para os avisos de Kicks')
p.add_argument('--chave', default='34bf7a0ff419a2a775b9')
p.add_argument('--fonte', required=True)
p.add_argument('--insignias', help='pasta com o bicho de cada tempo de inscrição; o nome começa pelos meses: 01-base.png, 12-meses.webp')
p.add_argument('--emotes', help='pasta de emotes; quem escrever !nome-do-arquivo no chat vê o emote na tela')
p.add_argument('--prefixo', default='', help='o que a Kick põe na frente do nome dos emotes, se não for o nome do canal')
p.add_argument('--avatar', help='imagem do dono do canal')
p.add_argument('--silhueta', help='imagem de uma cor só, para quem não é inscrito')
p.add_argument('--saida', default='.')
a = p.parse_args()

TIPOS = {'.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml'}
dados = lambda f: f'data:{TIPOS[f.suffix]};base64,' + base64.b64encode(f.read_bytes()).decode()
pasta = lambda d: sorted(f for f in pathlib.Path(d).iterdir() if f.suffix in TIPOS) if d else []
uma = lambda f: dados(pathlib.Path(f)) if f else ''
modelo = (pathlib.Path(__file__).parent / 'chat.modelo.html').read_text('utf-8')
trocas = dict(
    FONTE=base64.b64encode(pathlib.Path(a.fonte).read_bytes()).decode(), CANAL=a.canal, SALA=a.sala, IDCANAL=a.id_canal, CHAVE=a.chave,
    INSIGNIAS=json.dumps({int(re.match(r'\d+', f.name)[0]): dados(f) for f in pasta(a.insignias)}),
    EMOTES=json.dumps({f.stem.lower(): dados(f) for f in pasta(a.emotes)}), PREFIXO=a.prefixo.lower(), AVATAR=uma(a.avatar), SILHUETA=uma(a.silhueta))
for estilo in 'AB':
    t = modelo
    for k, v in dict(trocas, ESTILO=estilo).items():
        t = t.replace(f'@@{k}@@', v)
    (pathlib.Path(a.saida) / f'chat-{estilo}.html').write_text(t, 'utf-8')
