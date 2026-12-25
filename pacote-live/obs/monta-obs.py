#!/usr/bin/env python3
"""Gera a coleção de cenas do OBS para o pacote de live (versões A e B numa coleção só).

  python3 monta-obs.py --canal seucanal --saida cenas.json

O arquivo sai com marcadores que o instalar.ps1 troca no computador de quem vai transmitir:
  @@PASTA@@   pasta onde o pacote foi copiado, com barras normais
  @@CAMERA@@  identificação da câmera no Windows (vazio = escolher no OBS)
Câmera, jogo e avisos são os mesmos nas duas versões: configurou uma vez, vale para tudo.
"""
import argparse, json, uuid

TELA = (1920, 1080)
AVISO, TAMANHO = (900, 360), .55  # tamanho do arquivo e quanto dele aparece na tela
# onde o aviso aparece em cada cena (canto de cima, à esquerda): nunca em cima de título, link ou rosto
LUGAR = {'Começa': (66, 745), 'Jogo': (712, 20), 'Conversa': (470, 693), 'Voltamos': (66, 745), 'Valeu': (1021, 766)}

# o cartão da música: canto e escala em cada cena, na versão A e na B; no jogo ele só aparece quando a música troca
MUSICA = (520, 132)
LUGAR_MUSICA = {'Começa': ((1384, 26, 1), (1384, 26, 1)), 'Jogo': ((34, 548, 1), (34, 548, 1)), 'Conversa': ((866, 16, 1), (866, 24, 1)),
                'Voltamos': ((571, 786, .68), (56, 590, 1)), 'Valeu': ((1522, 786, .7), (1020, 620, 1))}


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


def item(n, nome, x=0, y=0, larg=None, alt=None, modo=2, visivel=True, escala=1.0):
    caixa = dict(bounds_type=modo, bounds={'x': float(larg), 'y': float(alt)}) if larg else dict(bounds_type=0, bounds={'x': 0.0, 'y': 0.0})
    return dict(name=nome, source_uuid=uid(nome), visible=visivel, locked=True, rot=0.0, pos={'x': float(x), 'y': float(y)},
                scale={'x': escala, 'y': escala}, align=5, bounds_align=0, bounds_crop=modo == 3, crop_left=0, crop_top=0, crop_right=0,
                crop_bottom=0, id=n, group_item_backup=False, scale_filter='disable' if escala == 1 else 'bicubic', blend_method='default', blend_type='normal',
                show_transition={'duration': 0}, hide_transition={'duration': 0}, private_settings={}, **caixa)


def colecao(canal, nome):
    fontes, ordem = [], []
    cheio = dict(larg=TELA[0], alt=TELA[1])
    fontes += [
        fonte('Captura do jogo', 'game_capture', dict(capture_mode='any_fullscreen', capture_cursor=True)),
        fonte('Tela inteira (reserva)', 'monitor_capture', {}),
        fonte('Câmera', 'dshow_input', dict(video_device_id='@@CAMERA@@', audio_output_mode=0), muted=True,
              private_settings=dict(mixer_hidden=True)),
        *[fonte(f'Chat {v}', 'browser_source', dict(is_local_file=True, local_file=f'@@PASTA@@/{v}/cenas/chat.html', width=426, height=791, css=''),
                private_settings=dict(mixer_hidden=True)) for v in 'AB'],
        *[fonte(f'Música {v}{extra}', 'browser_source', dict(is_local_file=True, local_file=f'@@PASTA@@/{v}/cenas/{arq}.html', width=MUSICA[0], height=MUSICA[1], css=''),
                private_settings=dict(mixer_hidden=True)) for v in 'AB' for extra, arq in (('', 'musica'), (' (jogo)', 'musica-jogo'))],
        fonte('Avisos', 'browser_source', dict(url='about:blank', width=AVISO[0], height=AVISO[1], reroute_audio=True)),
    ]
    for v in 'AB':
        cenas = [('Começa', 'telas/comeca.mp4'), ('Jogo', 'cenas/jogo.webm'), ('Conversa', 'cenas/conversa.webm'),
                 ('Voltamos', 'telas/voltamos.mp4'), ('Valeu', 'telas/valeu.mp4'), ('Offline', 'telas/offline.mp4')]
        for cena, arq in cenas:
            camada = f'{v} · arte {cena.lower()}'
            fontes.append(video(camada, f'{v}/{arq}'))
            pilha = []  # de baixo para cima
            if cena == 'Jogo':
                pilha = [('Captura do jogo', cheio), ('Tela inteira (reserva)', dict(cheio, visivel=False)),
                         ('Câmera', dict(x=44, y=700, larg=480, alt=270, modo=3)), (camada, cheio)]
            elif cena == 'Conversa':
                pilha = [('Câmera', dict(x=70, y=172, larg=1296, alt=729, modo=3)), (camada, cheio), (f'Chat {v}', dict(x=1424, y=172))]
            else:
                pilha = [(camada, cheio)]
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
    return dict(name=nome, current_scene=ordem[0]['name'], current_program_scene=ordem[0]['name'], scene_order=ordem, sources=fontes, groups=[],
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
