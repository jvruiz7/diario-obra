# Diz ao cartão do OBS o que está tocando no Spotify: lê do próprio Windows (os controles de mídia) e escreve agora.js nesta pasta.
# Não usa login nem internet. Funciona com o programa do Spotify no computador, e fecha sozinho quando o OBS fecha.
# -Mostra só lê uma vez e diz o que achou. -Simula lê de um arquivo, para testar sem Windows.
param([switch]$AbreObs, [string]$Programa, [switch]$Mostra, [string]$Processo = 'obs64', [string]$Simula)
$ErrorActionPreference = 'Stop'
$canal = '@@CANAL@@'; $pasta = $PSScriptRoot; $arq = Join-Path $pasta 'agora.js'
$semBom = New-Object System.Text.UTF8Encoding($false)
$script:windows = $false; $script:falhas = 0

# --- controles de mídia do Windows ---
function Espera($op, $tipo) { $t = $script:comoTarefa.MakeGenericMethod($tipo).Invoke($null, @($op)); if ($t.Wait(3000)) { $t.Result } }
function Prepara {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $script:comoTarefa = @([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    [void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $script:gerente = Espera ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    $script:windows = [bool]$script:gerente
}
function PeloWindows {
    $todas = @(); try { foreach ($x in $script:gerente.GetSessions()) { $todas += $x } } catch { }
    if ($todas.Count -eq 0) { try { $todas = @($script:gerente.GetCurrentSession()) } catch { } }
    $s = $todas | Where-Object { $_ -and $_.SourceAppUserModelId -match 'spotify' } | Select-Object -First 1
    if (-not $s) { return $null }
    $p = Espera ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $toca = "$($s.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing'; $pos = 0; $dur = 0
    try {
        $l = $s.GetTimelineProperties(); $dur = $l.EndTime.TotalSeconds; $pos = $l.Position.TotalSeconds
        if ($toca -and $l.LastUpdatedTime.Year -gt 2000) { $pos += ([DateTimeOffset]::Now - $l.LastUpdatedTime).TotalSeconds }
        if ($dur -le 0 -or $pos -lt 0 -or $pos -gt $dur + 5) { $dur = 0; $pos = 0 }
    } catch { $pos = 0; $dur = 0 }
    @{ t = [string]$p.Title; a = [string]$p.Artist; toca = $toca; pos = $pos; dur = $dur; imagem = $p.Thumbnail }
}
function BytesDaCapa($ref) {
    if ($ref -is [string]) { return , [IO.File]::ReadAllBytes($ref) }
    $fluxo = Espera ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $m = @([System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 })[0]
    $le = $m.Invoke($null, @($fluxo)); $mem = New-Object IO.MemoryStream; $le.CopyTo($mem); $le.Dispose(); , $mem.ToArray()
}
# o Spotify costuma entregar a capa menor, com margem e o logotipo embaixo; aqui fica só a capa
function Recorta($b) {
    try {
        Add-Type -AssemblyName System.Drawing
        $i = New-Object Drawing.Bitmap (New-Object IO.MemoryStream (, $b))
        if ($i.Width -ne 300 -or $i.Height -ne 300) { return , $b }
        $q = foreach ($c in @(3, 3), @(3, 150), @(296, 150), @(296, 296)) { $i.GetPixel($c[0], $c[1]).ToArgb() }
        if (@($q | Select-Object -Unique).Count -ne 1) { return , $b }
        $n = $i.Clone((New-Object Drawing.Rectangle 34, 1, 232, 232), $i.PixelFormat); $mem = New-Object IO.MemoryStream; $n.Save($mem, [Drawing.Imaging.ImageFormat]::Png); return , $mem.ToArray()
    } catch { return , $b }
}

# --- plano B: o título da janela do Spotify é "Artista - Música" enquanto toca (sem capa) ---
function PelaJanela {
    $t = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
    if ($t -and $t.MainWindowTitle -match '^(.+?) - (.+)$') { return @{ t = $Matches[2]; a = $Matches[1]; toca = $true; pos = 0; dur = 0; imagem = $null } }
}
function LeMusica {
    $m = $null
    if ($Simula) { if (Test-Path -LiteralPath $Simula) { $j = [IO.File]::ReadAllText($Simula) | ConvertFrom-Json; $m = @{ t = $j.t; a = $j.a; toca = $j.toca; pos = $j.pos; dur = $j.dur; imagem = $j.imagem } } }
    else {
        if ($script:windows) { try { $m = PeloWindows; $script:falhas = 0 } catch { $script:falhas++; if ($script:falhas -ge 10) { $script:windows = $false } } }
        if (-not $m) { $m = PelaJanela }
    }
    if (-not $m -or -not $m.t -or $m.t -match '^(Advertisement|An.ncio|Publicidade|Spotify.*)$' -or $m.a -eq 'Spotify') { return $null }   # nada, ou propaganda
    $m
}
function Escreve($d) {
    $novo = "$arq.novo"
    try { [IO.File]::WriteAllText($novo, 'musica(' + ($d | ConvertTo-Json -Compress) + ')', $semBom); Move-Item -LiteralPath $novo -Destination $arq -Force } catch { }   # o OBS estava lendo: fica para a próxima volta
}
function Agora { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Aberto { [bool](Get-Process $Processo -ErrorAction SilentlyContinue) }

if (-not $Simula) { try { Prepara } catch { } }
if ($Mostra) {
    $m = LeMusica
    if (-not $m) { Write-Host '  Spotify: nada tocando agora. Abra o programa do Spotify e dê play.' -ForegroundColor Yellow; exit 3 }
    $capa = 'sem capa'; if ($m.imagem) { try { if ((BytesDaCapa $m.imagem).Length -gt 100) { $capa = 'com capa' } } catch { } }
    Write-Host "  Spotify: $($m.t) - $($m.a)  ($capa)" -ForegroundColor Green; exit 0
}
if ($AbreObs -and -not (Aberto)) { Start-Process -FilePath $Programa -WorkingDirectory (Split-Path -Parent $Programa) -ArgumentList "--collection `"Live $canal`" --profile `"Kick $canal`"" }
$unico = New-Object Threading.Mutex($false, 'Local\MusicaDaLive'); $meu = $false
try { $meu = $unico.WaitOne(0) } catch { $meu = $true }   # o anterior caiu sem avisar
if (-not $meu) { exit 0 }
try { $Host.UI.RawUI.WindowTitle = 'Música da live' } catch { }
Write-Host "`n  MÚSICA DA LIVE`n" -ForegroundColor Cyan
Write-Host '  Esta janela lê o que está tocando no Spotify e mostra no cartão do OBS.'
Write-Host '  Deixe minimizada. Ela fecha sozinha quando você fechar o OBS.'

for ($i = 0; $i -lt 90 -and -not (Aberto); $i++) { Start-Sleep -Seconds 1 }
$id = ''; $capa = ''; $antes = ''; $volta = 0; $ultima = 0; $dito = ''; $posDita = 0
while (Aberto) {
    try {
        $m = LeMusica; $agora = Agora
        if (-not $m) { $chave = 'nada'; $d = [ordered]@{ id = ''; t = ''; a = ''; capa = ''; toca = $false; pos = 0; dur = 0; hora = $agora } }
        else {
            $novoId = "$($m.t)|$($m.a)"; if ($novoId -ne $id) { $id = $novoId; $antes = $capa; $capa = ''; $volta = 0 }
            $volta++
            if ($volta -le 5 -and $m.imagem) {
                # a capa às vezes chega depois do título: nas primeiras voltas confere de novo, e só aceita a mesma da música anterior se ela continuar
                try {
                    $b = BytesDaCapa $m.imagem
                    if ($b.Length -gt 100) {
                        $h = [BitConverter]::ToString([Security.Cryptography.MD5]::Create().ComputeHash($b)).Replace('-', '').Substring(0, 12).ToLower()
                        $nome = "capa-$h.png"
                        if ($nome -ne $antes -or $volta -ge 3) {
                            $f = Join-Path $pasta $nome; if (-not (Test-Path -LiteralPath $f)) { [IO.File]::WriteAllBytes($f, (Recorta $b)) }
                            if ($capa -ne $nome) { $capa = $nome; Get-ChildItem -LiteralPath $pasta -Filter 'capa-*.png' | Where-Object { $_.Name -ne $capa -and $_.Name -ne $antes } | Remove-Item -Force -ErrorAction SilentlyContinue }
                        }
                    }
                } catch { }
            }
            $chave = "$id|$capa|$($m.toca)"; $d = [ordered]@{ id = $id; t = $m.t; a = $m.a; capa = $capa; toca = [bool]$m.toca; pos = [Math]::Round($m.pos, 1); dur = [Math]::Round($m.dur, 1); hora = $agora }
        }
        $esperado = $posDita + ($agora - $ultima) / 1000
        if ($chave -ne $dito -or $agora - $ultima -ge 3000 -or ($d.dur -gt 0 -and [Math]::Abs($d.pos - $esperado) -gt 2)) { Escreve $d; $dito = $chave; $ultima = $agora; $posDita = $d.pos }
    } catch { }
    Start-Sleep -Milliseconds 900
}
Escreve ([ordered]@{ id = ''; t = ''; a = ''; capa = ''; toca = $false; pos = 0; dur = 0; hora = (Agora) })
