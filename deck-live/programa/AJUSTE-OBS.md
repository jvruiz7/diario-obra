# De onde vem cada ajuste do OBS

O botão "Ajustar o OBS" foi pensado para um Dell G3 15 (i7, 16 GB, RTX 2060 de notebook) que joga e transmite para a Kick no mesmo computador.

| Ajuste | Valor | Por quê |
|---|---|---|
| Codificador | NVENC H.264 | A Kick só aceita H.264. O NVENC é uma parte separada da placa: não disputa com o jogo como o x264 disputa o processador |
| Taxa | CBR, 6000 kbps, quadro-chave a cada 2 s | A Kick pede CBR, 1000 a 8000 kbps e 2 s. 6000 deixa folga na internet |
| Tamanho | 1080p60; no perfil "jogo pesado", 720p60 a 4500 kbps | 60 quadros é o teto da Kick |
| `lookahead` | desligado | Do OBS 31 em diante vem **ligado** por padrão (`plugins/obs-nvenc/nvenc-properties.c`) e pesa na placa |
| `adaptive_quantization` (31+) ou `psycho_aq` (30 e antes) | desligado | Também pesa na placa. Custa um pouco de nitidez em cena escura |
| Nome do codificador | `obs_nvenc_h264_tex` (31+) ou `jim_nvenc` (30 e antes) | O OBS trocou o nome e as chaves na versão 31. Conferido no código das versões 30.2.3, 31.1.2, 32.0.4 e 33.0.3 |
| `DynamicBitrate` | ligado | A internet falhou: baixa a qualidade em vez de perder quadros |
| OBS como administrador | sim | Sem isso o Windows recusa a prioridade na placa (`set_priority` em `libobs-d3d11/d3d11-subsystem.cpp`) e a live engasga quando o jogo usa 100% dela |
| Placa do OBS | NVIDIA | O jogo e o OBS precisam estar na mesma placa para a captura de jogo funcionar |
| Prioridade do processo | acima do normal | Jogo que usa todo o processador não segura o OBS |
| Gravação de fundo do Xbox | desligada | Grava escondido o tempo todo com o mesmo codificador |

Tudo que muda fica anotado antes em `obs-antes.json`, e o botão "Voltar como era" devolve cada valor. O perfil "jogo pesado" é uma cópia do principal: quem trocar a chave da live deve clicar em "Ajustar de novo".

## Mais de um site

- Quem manda é o plugin livre [obs-multi-rtmp](https://github.com/sorayuki/obs-multi-rtmp) 0.7.4.5. O programa baixa o arquivo oficial, confere o SHA-256 e põe em `C:\ProgramData\obs-studio\plugins`. Ele pede OBS 32.2 ou mais novo.
- Sem `video-config`, o plugin usa o codificador da live principal: a placa faz um vídeo só. Conferido no OBS: três recebedores, os mesmos quadros, um codificador.
- As chaves ficam no perfil do OBS, em `obs-multi-rtmp.json`, no mesmo lugar em que o OBS guarda a da live. Com elas na tela, a janela não sai na captura do OBS.
- 6000 kbps serve para todos: é o teto comum da Twitch, e a Kick aceita até 8000. A conta de 8 Mbps de upload por site é 6000 de vídeo, 160 de som e uma folga de 30%.
- Regras: parceiro da Kick que transmite também na Twitch ou no YouTube precisa ligar o aviso (`/multi on` no chat) e recebe metade do programa enquanto isso (help.kick.com, artigo 11091744). A Twitch pede qualidade igual ou melhor nela e não quer que se mande o público para outro site.

Fontes: help.kick.com (artigo 7066931 e perguntas 6-7 e 6-9), guia do NVENC da NVIDIA, obsproject.com/kb (Encoding Performance Troubleshooting, Laptop Troubleshooting) e o código do OBS.
