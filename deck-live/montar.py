#!/usr/bin/env python3
"""Monta o deck: junta fontes, desenhos e QR code numa página só (deck/tela.html), faz a demonstração, o programa (.exe) e o ZIP.
  python3 montar.py [--saida PASTA]      precisa de ffmpeg (sons da demonstração), Pillow (ícone) e SDK do .NET 8 (programa)"""
import argparse, base64, io, os, re, shutil, struct, subprocess, tempfile, zipfile
from PIL import Image, ImageDraw
AQUI = os.path.dirname(os.path.abspath(__file__)); F = lambda *p: os.path.join(AQUI, *p)
b64 = lambda a: base64.b64encode(open(a, 'rb').read()).decode(); le = lambda a: open(a, encoding='utf-8').read()
def ff(*a): subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)

def icone(n):
    k = 4; i = Image.new('RGB', (n * k, n * k), '#0a0d11'); d = ImageDraw.Draw(i); m, v = n * k * .14, n * k * .055; t = (n * k - 2 * m - 2 * v) / 3
    for y in range(3):
        for x in range(3):
            a, b = m + x * (t + v), m + y * (t + v); no_ar = (x, y) == (1, 1)
            if no_ar: d.rectangle([a + t * .14, b + t * .14, a + t * 1.14, b + t * 1.14], fill='#f2f5f6')
            d.rectangle([a, b, a + t, b + t], fill='#14cdf0' if no_ar else '#2c3840')
    return i.resize((n, n), Image.LANCZOS)

def ico(arq):
    """Tamanhos pequenos em BMP e o de 256 em PNG: é o que o Windows inteiro lê, do atalho à barra de tarefas."""
    fig = []
    for n in (16, 20, 24, 32, 48, 64, 256):
        b = io.BytesIO(); i = icone(n).convert('RGBA')
        if n == 256: i.save(b, 'PNG'); d = b.getvalue()
        else: i.save(b, 'ICO', sizes=[(n, n)], bitmap_format='bmp'); d = b.getvalue()[22:]
        fig.append((n, d))
    pos = 6 + 16 * len(fig); cab = struct.pack('<HHH', 0, 1, len(fig)); corpo = b''
    for n, d in fig: cab += struct.pack('<BBBBHHII', n % 256, n % 256, 0, 0, 1, 32, len(d), pos + len(corpo)); corpo += d
    open(arq, 'wb').write(cab + corpo)

def programa(saida):
    """O .exe para Windows. Compila daqui mesmo, em Linux, Mac ou Windows, com o SDK do .NET 8."""
    if not shutil.which('dotnet'): return print('sem o SDK do .NET: não montei o Deck da Live.exe')
    with tempfile.TemporaryDirectory() as tmp:
        r = subprocess.run(['dotnet', 'build', F('programa', 'DeckDaLive.csproj'), '-c', 'Release', '-nologo', '-v', 'q', '-o', tmp], capture_output=True, text=True)
        if r.returncode: raise SystemExit(r.stdout + r.stderr)
        e = os.path.join(saida, 'Deck da Live.exe'); shutil.copyfile(os.path.join(tmp, 'Deck da Live.exe'), e); print('exe', os.path.getsize(e) // 1024, 'KB')

def monta(saida):
    with tempfile.TemporaryDirectory() as tmp:
        ff('-f', 'lavfi', '-i', 'color=black:s=64x64:r=5:d=4', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp + '/d.mp4')
        t = le(F('fonte', 'tela.html')); qr = re.sub(r'^//.*\n', '', le(F('fonte', 'qrcode.js')), flags=re.M)
        for k, v in (('ANTON', b64(F('fonte', 'Anton.woff2'))), ('ARCHIVO', b64(F('fonte', 'Archivo.woff2'))), ('ICONES', le(F('fonte', 'icones.json'))), ('DORME', 'data:video/mp4;base64,' + b64(tmp + '/d.mp4')), ('QR', '/* QR Code Generator, Kazuhiko Arase, licenca MIT */\n' + qr)): t = t.replace(f'@@{k}@@', v)
        open(F('deck', 'tela.html'), 'w', encoding='utf-8').write(t.replace('/*@@DEMO@@*/', 'function demonstra() { }'))
        sons = {}
        for s in sorted(os.listdir(F('deck', 'sons'))):
            if s.endswith('.wav'): ff('-i', F('deck', 'sons', s), '-b:a', '56k', tmp + '/s.mp3'); sons[s[:-4]] = 'data:audio/mpeg;base64,' + b64(tmp + '/s.mp3')
        demo = t.replace("<script>\n'use strict';", "<script>window.DEMO = true;</script>\n<script>\n'use strict';", 1).replace('/*@@DEMO@@*/', 'const SONS_DEMO = ' + repr(sons) + ';\n' + le(F('fonte', 'demo.js')))
        demo = demo.replace('<title>Deck da Live</title>', '<title>Deck da Live</title>\n<meta name="claude:search" content="Demonstração de um painel de botões para live, no estilo de um stream deck, feito para usar no tablet com o OBS. A pessoa toca para trocar de cena, deixar o microfone mudo, gravar, entrar no ar e tocar sons, e pode editar os botões. Tem dois visuais: cartaz preto e ciano, e quarto à noite em neon. Aqui nada mexe no OBS de verdade.">')
        demo = demo.replace('<link rel="apple-touch-icon" href="/icone.png"><link rel="icon" href="/icone.png">', '')
    icone(180).save(F('deck', 'icone.png')); ico(F('deck', 'icone.ico'))
    os.makedirs(saida, exist_ok=True); open(os.path.join(saida, 'demonstracao.html'), 'w', encoding='utf-8').write(demo)
    z = os.path.join(saida, 'Deck-da-Live.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as o:
        for a in ('ABRIR-DECK.bat', 'DESFAZER.bat', 'COMECE-AQUI.txt', 'LICENCAS.txt'): o.write(F(a), 'Deck-da-Live/' + a)
        for raiz, _, arqs in os.walk(F('deck')):
            for a in sorted(arqs): p = os.path.join(raiz, a); o.write(p, 'Deck-da-Live/' + os.path.relpath(p, AQUI).replace(os.sep, '/'))
    programa(saida); print('tela', os.path.getsize(F('deck', 'tela.html')) // 1024, 'KB | demo', len(demo) // 1024, 'KB | zip', os.path.getsize(z) // 1024, 'KB')

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--saida', default=F('saida')); monta(p.parse_args().saida)
