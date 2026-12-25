# Funções que os instaladores dividem: falar com a pessoa, achar o OBS, ler e mudar as cenas sem estragar o resto.
$semBom = New-Object System.Text.UTF8Encoding($false)
$hora = Get-Date -Format 'yyyyMMdd-HHmmss'
function Diz($t, $cor = 'Gray') { Write-Host $t -ForegroundColor $cor }
function Espera($t) { if (-not $Teste) { [void](Read-Host $t) } }
function Texto($s) { '"' + ([string]$s).Replace('\', '\\').Replace('"', '\"') + '"' }

# leitor de JSON que guarda a posição de cada valor, para trocar só o pedaço certo do arquivo
function Le($t) { $script:pec = @([regex]::Matches($t, '"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,"]+')); $script:n = 0; Valor }
function Valor {
    if ($script:n -ge $script:pec.Count) { throw 'arquivo de cenas incompleto' }
    $p = $script:pec[$script:n]; $script:n++
    $o = @{ i = $p.Index; f = $p.Index + $p.Length; v = $p.Value; m = $null; l = $null }
    if ($p.Value -eq '{') {
        $o.m = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        while ($script:pec[$script:n].Value -ne '}') {
            if ($script:n -ge $script:pec.Count) { throw 'arquivo de cenas incompleto' }
            if ($script:pec[$script:n].Value -eq ',') { $script:n++; continue }
            $c = $script:pec[$script:n].Value.Trim('"'); $script:n += 2; $o.m[$c] = Valor
        }
        $o.f = $script:pec[$script:n].Index + 1; $script:n++
    } elseif ($p.Value -eq '[') {
        $o.l = New-Object System.Collections.ArrayList
        while ($script:pec[$script:n].Value -ne ']') {
            if ($script:n -ge $script:pec.Count) { throw 'arquivo de cenas incompleto' }
            if ($script:pec[$script:n].Value -eq ',') { $script:n++; continue }
            [void]$o.l.Add((Valor))
        }
        $o.f = $script:pec[$script:n].Index + 1; $script:n++
    }
    $o
}
function No($o, [string[]]$caminho) { foreach ($c in $caminho) { if (-not $o -or -not $o.m -or -not $o.m.ContainsKey($c)) { return $null }; $o = $o.m[$c] }; $o }
function Pega($o, [string[]]$caminho) {
    $x = No $o $caminho; if (-not $x) { return $null }
    if ($x.v[0] -eq '"') { return ('{"v":' + $x.v + '}' | ConvertFrom-Json).v }
    $x.v
}
function Aplica($p) {
    $t = $p.txt
    foreach ($x in @($p.trocas | Sort-Object -Property { $_[0].i } -Descending)) { $t = $t.Substring(0, $x[0].i) + $x[1] + $t.Substring($x[0].f) }
    [void]($t | ConvertFrom-Json)   # se algo saiu errado, para aqui, antes de gravar
    $t
}
function Aberto { [bool](Get-Process $Processo -ErrorAction SilentlyContinue) }
# lê cada coleção de cenas com a função $planeja e fica com as que interessam
function Colecoes($planeja) {
    if (-not (Test-Path -LiteralPath $dir)) { return }
    foreach ($x in (Get-ChildItem -LiteralPath $dir -Filter '*.json' | Where-Object { $_.Extension -eq '.json' })) {
        try { $p = & $planeja $x.FullName; if ($p.achou) { $p } } catch { Diz "Pulei $($x.Name): não consegui ler esse arquivo de cenas. ($($_.Exception.Message))" 'Yellow'; if ($Teste) { Diz $_.ScriptStackTrace } }
    }
}
# para mudar as cenas o OBS precisa estar fechado, senão ele grava por cima ao sair
function FechaObs {
    if (-not (Aberto)) { return }
    if ($Teste) { Diz 'OBS aberto: não mudei nada.' 'Yellow'; exit 2 }
    while (Aberto) { Diz 'O OBS está aberto. Se estiver em live, termine antes. Depois feche o OBS.' 'Yellow'; Espera 'Fechou? Aperte Enter' }
    Start-Sleep -Seconds 1
}
function Reserva($a) { $n = "$a.antes-$hora"; $k = 2; while (Test-Path -LiteralPath $n) { $n = "$a.antes-$hora-$k"; $k++ }; $n }   # nunca por cima de outra cópia
function Copia($de, $para) { # guarda o arquivo antigo, se for diferente
    $de = (Resolve-Path -LiteralPath $de).ProviderPath
    if (Test-Path -LiteralPath $para) {
        if ((Get-FileHash -LiteralPath $para).Hash -eq (Get-FileHash -LiteralPath $de).Hash) { return }
        Copy-Item -LiteralPath $para -Destination (Reserva $para)
    } else { [void](New-Item -ItemType Directory -Force -Path (Split-Path -Parent $para)) }
    Copy-Item -LiteralPath $de -Destination $para -Force
}
function GravaCenas($novas) { foreach ($a in $novas.Keys) { Copy-Item -LiteralPath $a -Destination (Reserva $a); [IO.File]::WriteAllText($a, $novas[$a], $semBom) } }
function AchaObs {
    $raizes = @()
    foreach ($k in 'HKLM:\SOFTWARE\OBS Studio', 'HKLM:\SOFTWARE\WOW6432Node\OBS Studio') { if (Test-Path $k) { $raizes += (Get-Item $k).GetValue('') } }
    $raizes += "$env:ProgramFiles\obs-studio", "${env:ProgramFiles(x86)}\Steam\steamapps\common\OBS Studio"
    $raizes | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'bin\64bit\obs64.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
# atalho que abre o OBS nas cenas certas; se o cartão da música estiver instalado, liga ele junto
function FazAtalho($atalho, $programa, $raiz) {
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($atalho); $musica = Join-Path $raiz 'musica\musica.ps1'
    if (Test-Path -LiteralPath $musica) {
        $lnk.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"; $lnk.WindowStyle = 7
        $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$musica`" -AbreObs -Programa `"$programa`""
    } else { $lnk.TargetPath = $programa; $lnk.Arguments = "--collection `"Live $canal`" --profile `"Kick $canal`"" }
    $lnk.WorkingDirectory = Split-Path -Parent $programa; $lnk.IconLocation = "$programa,0"; $lnk.Save()
}
