# Deck da Live: liga o servidor do deck neste computador e mostra o QR code para o tablet.
# Nada é instalado. O que muda no computador (só com o seu sim): a conexão do OBS é ligada, a porta é liberada
# para a sua rede e um atalho vai para a área de trabalho. -Desfaz desfaz tudo isso.
# -Teste e as pastas servem para conferir sem perguntar nada e sem abrir janelas.
param([string]$Dados, [string]$PastaObs, [string]$PastaVideos, [string]$Processo = 'obs64', [int]$Porta = 8787, [switch]$Desfaz, [switch]$Teste)
$ErrorActionPreference = 'Stop'
$semBom = New-Object System.Text.UTF8Encoding($false)
$regra = 'Deck da Live'
function Diz($t, $cor = 'Gray') { Write-Host $t -ForegroundColor $cor }
function Espera($t) { if (-not $Teste) { [void](Read-Host $t) } }
function ObsAberto { [bool](Get-Process $Processo -ErrorAction SilentlyContinue) }

# ---- a conexão do OBS (servidor WebSocket): nas versões novas fica no config.json; nas antigas, no global.ini
function EstadoObs {
    if (Test-Path -LiteralPath $obsJson) { try { $c = [IO.File]::ReadAllText($obsJson) | ConvertFrom-Json; if ($c.server_enabled) { return 'ligado' } else { return 'desligado' } } catch { } }
    if (Test-Path -LiteralPath $obsIni) { $t = [IO.File]::ReadAllText($obsIni); if ($t -match '(?ms)^\[OBSWebSocket\](.*?)(^\[|\z)') { if ($Matches[1] -match '(?m)^ServerEnabled=true') { return 'ligado' } else { return 'desligado' } } }
    'nunca'
}
# grava com a mesma marca de início (BOM) que o arquivo já tinha, e guarda uma cópia do antigo
function Grava($arq, $txt) {
    $b = [IO.File]::ReadAllBytes($arq); $comBom = $b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF
    $copia = "$arq.antes-do-deck"; if (-not (Test-Path -LiteralPath $copia)) { [IO.File]::WriteAllBytes($copia, $b) }
    [IO.File]::WriteAllText($arq, $txt, (New-Object System.Text.UTF8Encoding($comBom)))
}
function MudaObs([bool]$liga) {
    $v = "$liga".ToLower()
    if (Test-Path -LiteralPath $obsJson) {
        $t = [IO.File]::ReadAllText($obsJson); $novo = [regex]::Replace($t, '("server_enabled"\s*:\s*)(true|false)', "`${1}$v")
        if ($novo -notmatch '"server_enabled"') { return $false }
        [void]($novo | ConvertFrom-Json); Grava $obsJson $novo; return $true
    }
    if (Test-Path -LiteralPath $obsIni) {
        $t = [IO.File]::ReadAllText($obsIni); $novo = [regex]::Replace($t, '(?ms)(^\[OBSWebSocket\][^\[]*?^ServerEnabled=)(true|false)', "`${1}$v")
        if ($novo -ne $t) { Grava $obsIni $novo }
        return $novo -match "(?ms)^\[OBSWebSocket\][^\[]*?^ServerEnabled=$v"
    }
    $false
}

# ---- a porta na proteção do Windows: só esta porta, só para aparelhos da mesma rede
function TemRegra { try { [void](& netsh advfirewall firewall show rule "name=$regra"); $LASTEXITCODE -eq 0 } catch { $false } }
function Netsh($resto) { try { Start-Process netsh -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList "advfirewall firewall $resto" } catch { } }   # aqui o Windows pede a permissão
function Atalho { Join-Path ([Environment]::GetFolderPath('Desktop')) "$regra.lnk" }

try {
    if (-not $PastaObs) { $PastaObs = Join-Path $env:APPDATA 'obs-studio' }
    if (-not $Dados) { $Dados = Join-Path $env:LOCALAPPDATA 'DeckDaLive' }
    if (-not $PastaVideos) { $PastaVideos = [Environment]::GetFolderPath('MyVideos') }
    $obsJson = Join-Path $PastaObs 'plugin_config/obs-websocket/config.json'; $obsIni = Join-Path $PastaObs 'global.ini'
    try { $Host.UI.RawUI.WindowTitle = $regra } catch { }
    Diz "`n  DECK DA LIVE`n" 'Cyan'

    if ($Desfaz) {
        while (ObsAberto) { if ($Teste) { exit 2 }; Diz 'Feche o OBS para eu desfazer a conexão dele.' 'Yellow'; Espera 'Fechou? Aperte Enter' }
        if ((EstadoObs) -eq 'ligado') { [void](MudaObs $false); Diz '  Conexão do OBS desligada.' }
        if (-not $Teste) {
            if (TemRegra) { Netsh "delete rule name=`"$regra`""; if (TemRegra) { Diz '  A porta continua liberada: faltou a permissão.' 'Yellow' } else { Diz '  Porta fechada de novo.' } }
            if (Test-Path -LiteralPath (Atalho)) { Remove-Item -LiteralPath (Atalho); Diz '  Atalho removido.' }
        }
        Diz "  Seus botões continuam guardados em $Dados" ; Espera "`nPronto. Aperte Enter para fechar"; exit 0
    }

    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'tela.html'))) { throw 'Faltam arquivos. Extraia o ZIP inteiro numa pasta e abra o ABRIR-DECK de dentro dela.' }
    [void](New-Item -ItemType Directory -Force -Path $Dados)

    # já está aberto? só mostra a página
    $aberto = $false; try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Porta); $aberto = $true; $c.Close() } catch { }
    if ($aberto) {
        Diz "  O deck já está aberto (ou outro programa usa a porta $Porta)." 'Yellow'
        if ($Teste) { exit 3 }
        Start-Process "http://localhost:$Porta/"; Start-Sleep -Seconds 3; exit 0
    }

    # ---- primeira vez: prepara o computador, perguntando antes
    $feito = Join-Path $Dados 'preparado.txt'
    if (-not $Teste -and -not (Test-Path -LiteralPath $feito)) {
        Diz '  Primeira vez neste computador. Posso preparar tudo:'
        Diz '   1. Ligar a conexão do OBS, protegida por senha (servidor WebSocket).'
        Diz "   2. Liberar a porta $Porta só para aparelhos da sua rede. O Windows vai pedir permissão."
        Diz '   3. Pôr um atalho na área de trabalho.'
        if ((Read-Host "`n  Pode ser? (S/N)") -match '^[sS]') {
            if (-not (TemRegra)) {
                Netsh "add rule name=`"$regra`" dir=in action=allow protocol=TCP localport=$Porta remoteip=localsubnet profile=any"
                if (-not (TemRegra)) { Diz '  Não liberei a porta. Se o Windows perguntar sobre o PowerShell, clique em Permitir.' 'Yellow' }
            }
            $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Atalho))
            $lnk.TargetPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'ABRIR-DECK.bat'; $lnk.WorkingDirectory = Split-Path -Parent $PSScriptRoot; $lnk.WindowStyle = 7
            $ico = Join-Path $PSScriptRoot 'icone.ico'; if (Test-Path -LiteralPath $ico) { $lnk.IconLocation = "$ico,0" }
            $lnk.Save(); [IO.File]::WriteAllText($feito, 'sim', $semBom)
        } else { Diz '  Tudo bem, não mudei nada. O COMECE-AQUI.txt ensina a fazer na mão.' 'Yellow' }
    }
    if (((Test-Path -LiteralPath $feito) -or $Teste) -and (EstadoObs) -eq 'desligado') {
        # com o OBS aberto não adianta: ele grava por cima ao sair
        if (-not $Teste) { while (ObsAberto) { Diz "`n  Falta ligar a conexão do OBS. Se estiver em live, termine antes." 'Yellow'; if ((Read-Host '  Feche o OBS e aperte Enter (ou digite P para pular)') -match '^[pP]') { break } } }
        if (-not (ObsAberto)) { Start-Sleep -Milliseconds 800; if (MudaObs $true) { Diz '  Conexão do OBS ligada. Pode abrir o OBS.' 'Green' } }
    }
    if ((EstadoObs) -eq 'nunca') { Diz '  Não achei a conexão do OBS. Abra o OBS uma vez, feche, e abra o deck de novo.' 'Yellow' }

    # ---- código que o tablet usa para entrar: sorteado uma vez e guardado só aqui
    $arqChave = Join-Path $Dados 'chave.txt'; $chave = ''
    if (Test-Path -LiteralPath $arqChave) { $chave = [IO.File]::ReadAllText($arqChave).Trim() }
    if ($chave -notmatch '^[A-Z2-9]{4}-[A-Z2-9]{4}$') {
        $letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $b = New-Object byte[] 8; $s = [Security.Cryptography.RandomNumberGenerator]::Create(); $s.GetBytes($b)
        $x = -join ($b | ForEach-Object { $letras[$_ % 32] }); $chave = $x.Substring(0, 4) + '-' + $x.Substring(4); [IO.File]::WriteAllText($arqChave, $chave, $semBom)
    }

    $fonte = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'servidor.cs'))
    if ($PSVersionTable.PSVersion.Major -lt 6) { Add-Type -TypeDefinition $fonte -ReferencedAssemblies 'System', 'System.Core' -IgnoreWarnings } else { Add-Type -TypeDefinition $fonte -IgnoreWarnings }
    $srv = New-Object DeckDaLive.Servidor
    $srv.Pasta = $PSScriptRoot; $srv.Dados = $Dados; $srv.ObsJson = $obsJson; $srv.ObsIni = $obsIni; $srv.PastaVideos = $PastaVideos; $srv.ProcessoObs = $Processo; $srv.Porta = $Porta; $srv.Chave = $chave
    $srv.Liga()

    $ips = @([DeckDaLive.Servidor]::Enderecos())
    Diz "  No tablet, aponte a câmera para o QR code da página do deck." 'White'
    if ($ips.Count) { Diz "  Ou digite:  http://$($ips[0]):$Porta   código: $chave" } else { Diz '  Este computador está sem rede. Ligue o Wi-Fi ou o cabo.' 'Yellow' }
    Diz "  Os dois precisam estar na mesma rede. Deixe esta janela minimizada; fechar desliga o deck.`n"
    # a página com o QR code abre sozinha até o primeiro tablet entrar; depois, só se a pessoa quiser
    $veio = Join-Path $Dados 'tablet.txt'; $jaVeio = Test-Path -LiteralPath $veio
    if ($jaVeio) { Diz "  O QR code continua em http://localhost:$Porta" } elseif (-not $Teste) { Start-Process "http://localhost:$Porta/" }

    $frase = @{ servidor = 'OBS aberto, mas a conexão está desligada: Ferramentas > Configurações do servidor WebSocket > Ativar.'; senha = 'o OBS recusou a senha. Feche e abra o OBS.'; fechado = 'esperando o OBS abrir.'; procurando = 'procurando o OBS.' }
    $dito = ''
    while ($true) {
        if (-not $jaVeio -and $srv.TabletVeio) { [IO.File]::WriteAllText($veio, 'sim', $semBom); $jaVeio = $true }
        $agora = if ($srv.ObsLigado) { 'OBS conectado.' } else { $frase[$srv.Motivo] }; $agora = "$agora  Telas abertas: $($srv.Tablets)"
        if ($agora -ne $dito) { $cor = if ($srv.ObsLigado) { 'Green' } else { 'Yellow' }; Diz "  $(Get-Date -Format 'HH:mm')  $agora" $cor; $dito = $agora }
        Start-Sleep -Milliseconds 700
    }
} catch {
    Diz "`nNão deu certo: $($_.Exception.Message)" 'Red'
    Diz 'Mande uma foto desta tela que eu resolvo.'
    if ($Teste) { Diz $_.ScriptStackTrace; exit 1 }
    Espera "`nAperte Enter para fechar"; exit 1
}
