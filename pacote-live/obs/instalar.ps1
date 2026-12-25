# Instala o pacote de live no OBS: copia os arquivos, cria as cenas, o perfil e um atalho.
# Não mexe nas cenas nem nos perfis que já existem. -Teste e as pastas servem para conferir sem tocar no OBS.
param([string]$PastaObs, [string]$Destino, [string]$Atalho, [string]$Programa, [string]$Placa, [string]$Camera, [int]$Versao, [switch]$Refazer, [switch]$Teste)
$ErrorActionPreference = 'Stop'
$canal = '@@CANAL@@'; $colecao = "Live $canal"; $perfil = "Kick $canal"
$origem = Split-Path -Parent $PSScriptRoot
$semBom = New-Object System.Text.UTF8Encoding($false)
function Diz($t, $cor = 'Gray') { Write-Host $t -ForegroundColor $cor }
function Espera($t) { if (-not $Teste) { [void](Read-Host $t) } }
function Texto($s) { ([string]$s).Replace('\', '\\').Replace('"', '\"') }
function Grava($arq, $txt) {
    if (Test-Path -LiteralPath $arq) { Copy-Item -LiteralPath $arq -Destination ("$arq.antes-" + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
    [IO.File]::WriteAllText($arq, $txt, $semBom)
}
try {
    Diz "`n  PACOTE DE LIVE NO OBS  -  kick.com/$canal`n" 'Cyan'
    if (-not (Test-Path -LiteralPath (Join-Path $origem 'A/telas/comeca.mp4'))) { throw 'Os vídeos não estão aqui. Extraia o ZIP inteiro numa pasta e abra o INSTALAR-NO-OBS de dentro dela.' }

    # 1. onde está o OBS
    if (-not $Programa) {
        $raizes = @()
        foreach ($k in 'HKLM:\SOFTWARE\OBS Studio', 'HKLM:\SOFTWARE\WOW6432Node\OBS Studio') { if (Test-Path $k) { $raizes += (Get-Item $k).GetValue('') } }
        $raizes += "$env:ProgramFiles\obs-studio", "${env:ProgramFiles(x86)}\Steam\steamapps\common\OBS Studio"
        $Programa = $raizes | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'bin\64bit\obs64.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        if (-not $Programa) {
            Diz 'Não achei o OBS neste computador.' 'Yellow'
            Diz 'Instale por https://obsproject.com/pt-br/download e rode este instalador de novo.'
            Espera "`nAperte Enter para fechar"; exit 1
        }
    }
    if (-not $Versao -and (Test-Path -LiteralPath $Programa)) { $versao = [int](Get-Item -LiteralPath $Programa).VersionInfo.FileMajorPart }
    Diz "OBS encontrado (versão $versao)"
    if ($versao -gt 0 -and $versao -lt 28) { Diz 'Esse OBS é antigo. Atualize para a versão atual se alguma cena aparecer vazia.' 'Yellow' }
    while (-not $Teste -and (Get-Process obs64 -ErrorAction SilentlyContinue)) { Diz 'O OBS está aberto. Feche ele para eu continuar.' 'Yellow'; Espera 'Fechou? Aperte Enter' }

    # 2. arquivos num lugar fixo, para o OBS sempre achar
    if (-not $Destino) { $Destino = Join-Path ([Environment]::GetFolderPath('MyVideos')) $colecao }
    if (-not $PastaObs) { $PastaObs = Join-Path $env:APPDATA 'obs-studio' }
    [void](New-Item -ItemType Directory -Force -Path $Destino)
    $Destino = (Resolve-Path -LiteralPath $Destino).ProviderPath
    if ($Destino -ne (Resolve-Path -LiteralPath $origem).ProviderPath) {
        Diz 'Copiando os vídeos...'
        foreach ($p in 'A', 'B') { Copy-Item -LiteralPath (Join-Path $origem $p) -Destination $Destino -Recurse -Force }
        foreach ($t in 'LEIA-ME.txt', 'COMECE-AQUI.txt') { Copy-Item -LiteralPath (Join-Path $origem $t) -Destination $Destino -Force }
    }
    $pasta = $Destino.Replace('\', '/')

    # 3. câmera e placa de vídeo
    $nomeCam = $Camera; $idCam = $Camera
    if (-not $Camera -and -not $Teste) {
        $cam = Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object { $_.Service -eq 'usbvideo' -and $_.Status -eq 'OK' } | Select-Object -First 1
        if ($cam) {
            $nomeCam = $cam.Name
            $caminho = '\\?\' + $cam.PNPDeviceID.ToLower().Replace('\', '#') + '#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\global'
            $idCam = $nomeCam.Replace('#', '#22').Replace(':', '#3A') + ':' + $caminho.Replace('#', '#22').Replace(':', '#3A')
        }
    }
    if (-not $Placa -and -not $Teste) { $Placa = (Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }) -join ' | ' }
    $comum = [ordered]@{ rate_control = 'CBR'; bitrate = 6000; keyint_sec = 2; profile = 'high'; bf = 2 }
    if ($Placa -match 'RTX|GTX') {
        if ($versao -ge 31) { $codif = 'obs_nvenc_h264_tex'; $comum['preset'] = 'p5' } else { $codif = 'jim_nvenc'; $comum['preset2'] = 'p5' }
        $comum['tune'] = 'hq'; $comum['multipass'] = 'qres'; $nomePlaca = 'placa NVIDIA'
    } elseif ($Placa -match 'Radeon') { $codif = 'h264_texture_amf'; $comum['preset'] = 'quality'; $nomePlaca = 'placa AMD'
    } elseif ($Placa -match 'Intel.*(UHD|Iris|Arc|HD Graphics|Graphics)') { $codif = 'obs_qsv11_v2'; $comum['target_usage'] = 'TU4'; $nomePlaca = 'vídeo Intel'
    } else { $codif = 'obs_x264'; $comum['preset'] = 'veryfast'; $nomePlaca = 'processador' }

    # 4. cenas
    $dirCenas = Join-Path $PastaObs 'basic/scenes'; [void](New-Item -ItemType Directory -Force -Path $dirCenas)
    $txt = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'cenas.json'), [Text.Encoding]::UTF8)
    $txt = $txt.Replace('@@PASTA@@', (Texto $pasta)).Replace('@@CAMERA@@', (Texto $idCam))
    [void]($txt | ConvertFrom-Json)
    $arqCenas = Join-Path $dirCenas ($colecao.Replace(' ', '_') + '.json'); $grava = $true
    if ((Test-Path -LiteralPath $arqCenas) -and -not $Refazer) {
        # já instalado: câmera, link dos avisos e o que mais foi ajustado ficam, a não ser que a pessoa peça
        $grava = (-not $Teste) -and ((Read-Host 'As cenas já estão no OBS. Refazer do zero? Perde a câmera e o link dos avisos (S/N)') -match '^[sS]')
    }
    if ($grava) { Grava $arqCenas $txt } else { Diz 'Cenas mantidas como estavam. Para trocar só o chat, abra depois o INSTALAR-CHAT.' }

    # 5. perfil: 1080p, 60 quadros, 6000 kbps
    $dirPerfil = Join-Path $PastaObs ('basic/profiles/' + $perfil.Replace(' ', '_')); [void](New-Item -ItemType Directory -Force -Path $dirPerfil)
    $videos = [Environment]::GetFolderPath('MyVideos').Replace('\', '/')
    $ini = @('[General]', "Name=$perfil", '', '[Output]', 'Mode=Advanced', '', '[AdvOut]', "Encoder=$codif", 'TrackIndex=1', 'ApplyServiceSettings=true',
        'RecType=Standard', "RecFilePath=$videos", 'RecFormat2=mkv', 'RecEncoder=none', 'RecTracks=1', 'Track1Bitrate=160', '', '[Video]', 'BaseCX=1920', 'BaseCY=1080',
        'OutputCX=1920', 'OutputCY=1080', 'FPSType=0', 'FPSCommon=60', 'ScaleType=bicubic', '', '[Audio]', 'SampleRate=48000', 'ChannelSetup=Stereo', '') -join "`r`n"
    Grava (Join-Path $dirPerfil 'basic.ini') $ini
    Grava (Join-Path $dirPerfil 'streamEncoder.json') ($comum | ConvertTo-Json -Compress)
    $servico = Join-Path $dirPerfil 'service.json'   # guarda a chave da live: se já existe, fica como está
    if (-not (Test-Path -LiteralPath $servico)) {
        Grava $servico '{"type":"rtmp_custom","settings":{"server":"rtmps://fa723fc1b171.global-contribute.live-video.net:443/app","key":"","use_auth":false,"bwtest":false}}'
    }

    # 6. atalho que já abre o OBS nas cenas certas
    if (-not $Teste) {
        if (-not $Atalho) { $Atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) "$colecao.lnk" }
        $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($Atalho)
        $lnk.TargetPath = $Programa; $lnk.WorkingDirectory = Split-Path -Parent $Programa
        $lnk.Arguments = "--collection `"$colecao`" --profile `"$perfil`""; $lnk.Save()
    }

    Diz "`nPRONTO`n" 'Green'
    Diz "  Cenas:    $colecao  (A e B)"
    Diz "  Perfil:   $perfil  (1080p, 60 quadros, 6000 kbps, usando $nomePlaca)"
    if ($nomeCam) { Diz "  Câmera:   $nomeCam" } else { Diz '  Câmera:   não achei; no OBS, dois cliques em "Câmera" e escolha a sua' 'Yellow' }
    Diz "  Arquivos: $Destino"
    Diz "`nAbra o OBS pelo atalho `"$colecao`" da área de trabalho." 'Cyan'
    Diz 'Falta só você: a chave da live e o link dos avisos (veja o COMECE-AQUI.txt).'
    if (-not $Teste) { if ((Read-Host "`nAbrir o OBS agora? (S/N)") -match '^[sS]') { Start-Process -FilePath $Atalho } }
} catch {
    Diz "`nNão deu certo: $($_.Exception.Message)" 'Red'
    Diz 'Mande uma foto desta tela que eu resolvo.'
    if ($Teste) { exit 1 }
    Espera "`nAperte Enter para fechar"; exit 1
}
