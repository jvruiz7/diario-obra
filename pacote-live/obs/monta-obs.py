#!/usr/bin/env python3
"""Gera a coleção de cenas do OBS para o pacote de live (versões A e B numa coleção só).

  python3 monta-obs.py --canal seucanal --saida cenas.json

O arquivo sai com marcadores que o instalar.ps1 troca no computador de quem vai transmitir:
  @@PASTA@@   pasta onde o pacote foi copiado, com barras normais
  @@CAMERA@@  identificação da câmera no Windows (vazio = escolher no OBS)
Câmera, jogo e avisos são os mesmos nas duas versões: configurou uma vez, vale para tudo.
Cada desenho é uma fonte solta, destrancada, para arrastar e mudar de tamanho; só o fundo e a captura ficam trancados.
Câmera e moldura andam juntas num grupo, e o chat com a caixa dele também. O recorte de cada peça vem de pecas.json.
"""
import argparse, json, os, uuid

TELA = (1920, 1080)
AVISO, TAMANHO = (900, 360), .55  # tamanho do arquivo e quanto dele aparece na tela
# onde o aviso aparece em cada cena (canto de cima, à esquerda): nunca em cima de título, link ou rosto
LUGAR = {'Começa': (66, 745), 'Jogo': (712, 20), 'Conversa': (470, 693), 'Voltamos': (66, 745), 'Valeu': (1021, 766)}

# o cartão da música: canto e escala em cada cena, na versão A e na B; no jogo ele só aparece quando a música troca
MUSICA = (520, 132)
LUGAR_MUSICA = {'Começa': ((1510, 26, .75), (1510, 26, .75)), 'Jogo': ((15, 748, .62), (15, 748, .62)), 'Conversa': ((996, 34, .75), (996, 40, .75)),
                'Voltamos': ((571, 786, .68), (80, 590, .75)), 'Valeu': ((1522, 786, .7), (1040, 620, .75))}

PECAS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pecas.json'), encoding='utf-8'))
MOLDURA, MIOLO = (576, 436), (48, 48, 480, 270)  # a moldura solta e o buraco dela
CAMERA = {'Jogo': (0, 807, .625), 'React': (1550, 807, .625)}  # canto e escala da moldura solta; a imagem da câmera fica com 300 x 169
CONVERSA = dict(camera=(70, 172, 1296, 729), chat=(1424, 172, 426, 791))


def uid(nome):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'pacote-live/' + nome))


def fonte(nome, tipo, ajustes, **mais):
    f = dict(name=nome, uuid=uid(nome), id=tipo, versioned_id=tipo, settings=ajustes, mixers=255, sync=0, flags=0,
             volume=1.0, balance=0.5, enabled=True, muted=False, monitoring_type=0, hotkeys={}, private_settings={})
    f.update(mais)
    return f


def video(nome, arquivo):
    alfa = arquivo.endswith('.webm')  # o vídeo com transparência não passa pela placa de vídeo
    return fonte(nome, 'ffmpeg_source', dict(is_local_file=True, local_file='@@PASTA@@/' + arquivo, looping=True,
                 restart_on_activate=True, close_when_inactive=True, clear_on_media_end=False, hw_decode=not alfa),
                 private_settings=dict(mixer_hidden=True))


def grupo(nome, larg, alt, itens):
    return fonte(nome, 'group', dict(custom_size=True, cx=larg, cy=alt, id_counter=len(itens), items=[item(i + 1, n, **k) for i, (n, k) in enumerate(itens)]), mixers=0)


def item(n, nome, x=0, y=0, larg=None, alt=None, modo=2, visivel=True, escala=1.0, solto=True, filtro=None, fechado=False):
    caixa = dict(bounds_type=modo, bounds={'x': float(larg), 'y': float(alt)}) if larg else dict(bounds_type=0, bounds={'x': 0.0, 'y': 0.0})
    return dict(name=nome, source_uuid=uid(nome), visible=visivel, locked=not solto, rot=0.0, pos={'x': float(x), 'y': float(y)},
                scale={'x': escala, 'y': escala}, align=5, bounds_align=0, bounds_crop=modo == 3, crop_left=0, crop_top=0, crop_right=0,
                crop_bottom=0, id=n, group_item_backup=False, scale_filter=filtro or ('disable' if escala == 1 else 'bicubic'), blend_method='default', blend_type='normal',
                show_transition={'duration': 0}, hide_transition={'duration': 0}, private_settings=dict(collapsed=True) if fechado else {}, **caixa)


def colecao(canal, nome):
    fontes, ordem, grupos = [], [], []
    cheio = dict(larg=TELA[0], alt=TELA[1], solto=False)
    escondida = dict(mixer_hidden=True)
    pagina = lambda nome, arq, larg, alt: fonte(nome, 'browser_source', dict(is_local_file=True, local_file='@@PASTA@@/' + arq, width=larg, height=alt, css=''), private_settings=escondida)
    fontes += [
        fonte('Captura do jogo', 'game_capture', dict(capture_mode='any_fullscreen', capture_cursor=True)),
        fonte('Tela inteira (reserva)', 'monitor_capture', {}),
        fonte('Janela do react', 'window_capture', dict(cursor=True)),
        fonte('Câmera', 'dshow_input', dict(video_device_id='@@CAMERA@@', audio_output_mode=0), muted=True, private_settings=escondida),
        *[pagina(f'Chat {v}', f'{v}/cenas/chat.html', 426, 791) for v in 'AB'],
        *[pagina(f'Música {v}{extra}', f'{v}/cenas/{arq}.html', *MUSICA) for v in 'AB' for extra, arq in (('', 'musica'), (' (jogo)', 'musica-jogo'))],
        fonte('Avisos', 'browser_source', dict(url='about:blank', width=AVISO[0], height=AVISO[1], reroute_audio=True)),
    ]
    for v in 'AB':
        P, tem = PECAS[v], set()

        def peca(nome, arquivo):
            if nome not in tem:
                tem.add(nome)
                fontes.append(fonte(nome, 'image_source', dict(file=f'@@PASTA@@/{v}/pecas/{arquivo}')) if arquivo.endswith('.png') else video(nome, f'{v}/pecas/{arquivo}'))
            return nome

        def camera(cena):  # a câmera com a moldura solta, num grupo
            x, y, k = CAMERA[cena]
            nome = f'{v} · câmera {cena.lower()}'
            grupos.append(grupo(nome, *MOLDURA, [('Câmera', dict(x=MIOLO[0], y=MIOLO[1], larg=MIOLO[2], alt=MIOLO[3], modo=3, filtro='area')), (peca(f'{v} · moldura', 'jogo-moldura.webm'), {})]))
            return nome, dict(x=x, y=y, escala=k, fechado=True)

        for cena, arq in (('Começa', 'comeca'), ('Jogo', None), ('Conversa', 'conversa'), ('React', None), ('Voltamos', 'voltamos'), ('Valeu', 'valeu'), ('Offline', 'offline')):
            solta = lambda q, nome: (peca(f'{v} · {nome} {cena.lower()}', f'{arq}-{q}.webm'), dict(x=P[f'{arq}-{q}'][0], y=P[f'{arq}-{q}'][1]))
            # de baixo para cima
            if cena in ('Jogo', 'React'):  # tela livre: só a captura e a câmera
                pilha = [('Captura do jogo' if cena == 'Jogo' else 'Janela do react', cheio), ('Tela inteira (reserva)', dict(cheio, visivel=False)), camera(cena)]
            elif cena == 'Conversa':
                pilha = [(peca(f'{v} · fundo conversa', 'conversa-fundo.mp4'), cheio), solta('titulo', 'título')]
                for nome, dentro, modo in (('câmera', 'Câmera', 3), ('chat', f'Chat {v}', None)):
                    q, (x, y, larg, alt) = P['conversa-' + nome.replace('â', 'a')], CONVERSA[nome.replace('â', 'a')]
                    moldura = (peca(f'{v} · moldura {nome} conversa', f'conversa-{nome.replace("â", "a")}.webm'), {})
                    miolo = (dentro, dict(x=x - q[0], y=y - q[1], **(dict(larg=larg, alt=alt, modo=modo) if modo else {})))
                    grupos.append(grupo(f'{v} · {nome} conversa', q[2], q[3], [miolo, moldura] if modo else [moldura, miolo]))
                    pilha.append((f'{v} · {nome} conversa', dict(x=q[0], y=q[1], fechado=True)))
            else:
                link = P['valeu-link' if cena == 'Valeu' else 'comeca-link']
                pilha = [(peca(f'{v} · fundo', 'fundo.mp4') if v == 'A' else peca(f'{v} · fundo {cena.lower()}', f'{arq}-fundo.mp4'), cheio), solta('personagem', 'personagem'), solta('titulo', 'título'),
                         (peca(f'{v} · link', 'link.png'), dict(x=link[0], y=link[1]))]
            if cena in LUGAR_MUSICA:
                mx, my, me = LUGAR_MUSICA[cena]['AB'.index(v)]
                pilha.append((f'Música {v}' + (' (jogo)' if cena == 'Jogo' else ''), dict(x=mx, y=my, escala=me)))
            if cena in LUGAR:
                pilha.append(('Avisos', dict(x=LUGAR[cena][0], y=LUGAR[cena][1], escala=TAMANHO)))
            itens = [item(i + 1, n, **k) for i, (n, k) in enumerate(pilha)]
            cn = f'{v} · {cena}'
            ordem.append({'name': cn})
            fontes.append(fonte(cn, 'scene', dict(id_counter=len(itens), custom_size=False, items=itens), mixers=0,
                                private_settings=dict(transition=f'Glitch {v}', transition_duration=1700)))
    mic = fonte('Microfone', 'wasapi_input_capture', dict(device_id='default'), filters=[
        fonte('Tirar o ruído', 'noise_suppress_filter_v2', dict(method='rnnoise'), mixers=0),
        fonte('Limitador', 'limiter_filter', dict(threshold=-3.0, release_time=60), mixers=0)])
    # 1 = só monitorar: toca no fone e entra na live pela captura do som do computador; com 2 sairia dobrado
    trans = [dict(name=f'Glitch {v}', id='obs_stinger_transition', settings=dict(path=f'@@PASTA@@/{v}/transicao/transicao.webm',
                  tp_type=0, transition_point=700, audio_monitoring=1, audio_fade_style=1, hw_decode=False, preload=True)) for v in 'AB']
    return dict(name=nome, current_scene=ordem[0]['name'], current_program_scene=ordem[0]['name'], scene_order=ordem, sources=fontes, groups=grupos,
                DesktopAudioDevice1=fonte('Som do computador', 'wasapi_output_capture', dict(device_id='default')), AuxAudioDevice1=mic,
                transitions=trans, current_transition='Glitch A', transition_duration=300, quick_transitions=[], saved_projectors=[],
                preview_locked=False, scaling_enabled=False, scaling_level=0, scaling_off_x=0.0, scaling_off_y=0.0, modules={})


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--canal', default='seucanal')
    p.add_argument('--nome', default=None)
    p.add_argument('--saida', default='cenas.json')
    a = p.parse_args()
    json.dump(colecao(a.canal, a.nome or f'Live {a.canal}'), open(a.saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
