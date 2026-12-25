# Põe o cartão "tocando agora" nas cenas do pacote que já estão no OBS. O desenho e o lugar de cada um vêm do cenas.json; o resto das cenas não muda.
param([string]$PastaObs, [string]$Processo = 'obs64', [string]$Simula, [switch]$Teste)
$ErrorActionPreference = 'Stop'
$canal = '@@CANAL@@'; $origem = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'comum.ps1')

function Planeja($arq) {
    $txt = [IO.File]::ReadAllText($arq, [Text.Encoding]::UTF8)
    $r = Le $txt; $p = @{ arq = $arq; txt = $txt; trocas = @(); raiz = $null; achou = $false }
    $lista = No $r 'sources'; if (-not $lista -or -not $lista.l -or $lista.l.Count -eq 0) { return $p }
    $tem = $false
    foreach ($f in $lista.l) {
        $a = [string](Pega $f 'settings', 'local_file')
        if (-not $p.raiz -and $a -match '^(.+)/[AB]/(telas|cenas)/[^/]+$') { $p.raiz = $Matches[1] }
        if ($a -match '/cenas/musica(-jogo)?\.html$') { $tem = $true }
    }
    if (-not $p.raiz) { return $p }
    $p.achou = $true; if ($tem) { return $p }
    $raizJson = (Texto $p.raiz).Trim('"'); $cenas = @{}
    foreach ($f in $lista.l) { if (No $f 'settings', 'items') { $cenas[(Pega $f 'name')] = $f } }
    $novas = ''; $postas = @{}
    foreach ($f in (No $modelo 'sources').l) {
        $itens = No $f 'settings', 'items'; $nomeCena = Pega $f 'name'
        if (-not $itens -or -not $cenas.ContainsKey($nomeCena)) { continue }
        foreach ($it in $itens.l) {
            $nome = Pega $it 'name'; if ($nome -notlike 'Música *') { continue }
            $dela = $cenas[$nomeCena]; $la = No $dela 'settings', 'items'; $num = 0; $avisos = $null
            foreach ($x in $la.l) { $num = [Math]::Max($num, [int](Pega $x 'id')); if ((Pega $x 'name') -eq 'Avisos') { $avisos = $x } }
            $num++; $n = $it.m['id']; $texto = $txtModelo.Substring($it.i, $n.i - $it.i) + $num + $txtModelo.Substring($n.f, $it.f - $n.f)
            # embaixo dos avisos, para eles nunca ficarem tapados
            if ($avisos) { $p.trocas += , @(@{ i = $avisos.i; f = $avisos.i }, "$texto,") }
            else { if ($la.l.Count -gt 0) { $texto = ",$texto" }; $p.trocas += , @(@{ i = $la.f - 1; f = $la.f - 1 }, $texto) }
            $cont = No $dela 'settings', 'id_counter'; if ($cont) { $p.trocas += , @($cont, "$num") }
            $postas[$nome] = 1
        }
    }
    foreach ($f in (No $modelo 'sources').l) { if ($postas.ContainsKey((Pega $f 'name'))) { $novas += ',' + $txtModelo.Substring($f.i, $f.f - $f.i).Replace('@@PASTA@@', $raizJson) } }
    if ($novas) { $ult = $lista.l[$lista.l.Count - 1]; $p.trocas += , @(@{ i = $ult.f; f = $ult.f }, $novas) }
    $p
}

try {
    if (-not (Test-Path -LiteralPath (Join-Path $origem 'musica/musica.ps1'))) { throw 'O cartão não está aqui. Extraia o ZIP inteiro numa pasta e abra o ATUALIZAR de dentro dela.' }
    if (-not $PastaObs) { $PastaObs = Join-Path $env:APPDATA 'obs-studio' }
    $dir = Join-Path $PastaObs 'basic/scenes'
    $txtModelo = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'cenas.json'), [Text.Encoding]::UTF8); $modelo = Le $txtModelo
    $planos = @(Colecoes ${function:Planeja})
    if ($planos.Count -eq 0) { Diz '  Cartão da música: não achei as cenas do pacote no OBS. Rode antes o INSTALAR-NO-OBS do pacote completo.' 'Yellow'; Espera "`nAperte Enter para fechar"; exit 0 }
    if ($planos | Where-Object { $_.trocas.Count -gt 0 }) { if (Aberto) { FechaObs; $planos = @(Colecoes ${function:Planeja}) } }
    $novasCenas = @{}; foreach ($p in $planos) { if ($p.trocas.Count -gt 0) { $novasCenas[$p.arq] = Aplica $p } }
    foreach ($r in ($planos | ForEach-Object { $_.raiz } | Select-Object -Unique)) {
        foreach ($a in 'A/cenas/musica.html', 'A/cenas/musica-jogo.html', 'B/cenas/musica.html', 'B/cenas/musica-jogo.html', 'musica/musica.ps1') { Copia (Join-Path $origem $a) "$r/$a" }
    }
    GravaCenas $novasCenas
    Diz '  Cartão da música: pronto.' 'Green'

    $raiz = $planos[0].raiz; $leitor = "$raiz/musica/musica.ps1"; $atalho = $null
    if (-not $Teste) {
        $programa = AchaObs; $atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) "Live $canal.lnk"
        if ($programa) { FazAtalho $atalho $programa $raiz.Replace('/', '\') } else { $atalho = $null; Diz '  Não achei o programa do OBS para arrumar o atalho.' 'Yellow' }
    }
    $mais = @{}; if ($Simula) { $mais.Simula = $Simula }
    try { & $leitor -Mostra @mais } catch { Diz "  Spotify: não consegui ler ($($_.Exception.Message))" 'Yellow' }

    Diz "`nPRONTO`n" 'Green'
    Diz "  Abra o OBS sempre pelo atalho `"Live $canal`" da área de trabalho:"
    Diz '  é ele que liga o cartão da música. Quando o OBS fecha, ele desliga sozinho.'
    if ($novasCenas.Count -gt 0) { Diz "  Guardei uma cópia das cenas de antes em:`n  $dir" }
    if (-not $Teste) {
        if ($atalho -and -not (Aberto)) { if ((Read-Host "`nAbrir o OBS agora? (S/N)") -match '^[sS]') { Start-Process -FilePath $atalho } }
        else { Espera "`nAperte Enter para fechar" }
    }
} catch {
    Diz "`nNão deu certo: $($_.Exception.Message)" 'Red'
    Diz 'Mande uma foto desta tela que eu resolvo.'
    if ($Teste) { Diz $_.ScriptStackTrace; exit 1 }
    Espera "`nAperte Enter para fechar"; exit 1
}
