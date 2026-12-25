# Deixa as cenas do OBS com as peças soltas: troca o desenho de tela cheia por título, personagem, moldura e chat separados, que dá para arrastar
# e mudar de tamanho. Põe também a cena de react e o cartão da música, se ainda não tiver. O desenho e o lugar de tudo vêm do cenas.json;
# o que a pessoa pôs por conta própria fica como está. Rodar de novo não muda nada.
param([string]$PastaObs, [string]$Processo = 'obs64', [string]$Simula, [switch]$Teste)
$ErrorActionPreference = 'Stop'
$canal = '@@CANAL@@'; $origem = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'comum.ps1')

# texto de um pedaço do modelo com alguns valores trocados: cada troca é (nó, texto novo)
function Pedaco($o, $trocas) {
    $t = $txtModelo.Substring($o.i, $o.f - $o.i)
    foreach ($x in @($trocas | Sort-Object -Property { $_[0].i } -Descending)) { $t = $t.Substring(0, $x[0].i - $o.i) + $x[1] + $t.Substring($x[0].f - $o.i) }
    $t
}
function Mesmo($a, $b) { $a -and $b -and [object]::ReferenceEquals($a, $b) }
function Arquivo($f) { $a = Pega $f 'settings', 'local_file'; if (-not $a) { $a = Pega $f 'settings', 'file' }; ([string]$a).Replace('\', '/') }
$desenho = '/([AB])/(telas/(comeca|voltamos|valeu|offline)\.mp4|cenas/(jogo|conversa)\.webm)$'   # os desenhos de tela cheia de antes

function Planeja($arq) {
    $txt = [IO.File]::ReadAllText($arq, [Text.Encoding]::UTF8)
    $r = Le $txt; $p = @{ arq = $arq; txt = $txt; trocas = @(); raiz = $null; achou = $false; soltou = $false }
    $lista = No $r 'sources'; if (-not $lista -or -not $lista.l -or $lista.l.Count -eq 0) { return $p }
    $grupos = No $r 'groups'
    # 1. o que a pessoa tem
    $porId = @{}; $porNome = New-Object 'System.Collections.Generic.Dictionary[string,object]'; $temMusica = $false; $cameraDela = $null
    $dela = @($lista.l); if ($grupos -and $grupos.l) { $dela += @($grupos.l) }
    foreach ($f in $dela) {
        $u = Pega $f 'uuid'; if ($u) { $porId[$u] = $f }; $porNome[(Pega $f 'name')] = $f; $a = Arquivo $f
        if (-not $p.raiz -and $a -match '^(.+)/[AB]/(telas|cenas|pecas)/[^/]+$') { $p.raiz = $Matches[1] }
        if ($a -match '/cenas/musica(-jogo)?\.html$') { $temMusica = $true }
        if (-not $cameraDela -and (Pega $f 'id') -eq 'dshow_input') { $cameraDela = $f }
    }
    if (-not $p.raiz) { return $p }
    $p.achou = $true; $raizJson = (Texto $p.raiz).Trim('"')
    $fonteDe = { param($it) $u = Pega $it 'source_uuid'; if ($u -and $porId.ContainsKey($u)) { return $porId[$u] }; $n = Pega $it 'name'; if ($porNome.ContainsKey($n)) { return $porNome[$n] }; $null }

    # 2. fonte do modelo -> fonte dela, mesmo que tenha trocado o nome
    $par = @{}
    $acha = { param($nome)
        if ($par.ContainsKey($nome)) { return $par[$nome] }
        $m = $fonteModelo[$nome]; $u = Pega $m 'uuid'; $x = $null
        if ($porId.ContainsKey($u)) { $x = $porId[$u] } elseif ($porNome.ContainsKey($nome)) { $x = $porNome[$nome] }
        elseif ((Pega $m 'id') -eq 'browser_source') { $fim = (Arquivo $m) -replace '^@@PASTA@@', ''; if ($fim) { $x = $dela | Where-Object { (Arquivo $_).EndsWith($fim) } | Select-Object -First 1 } }
        elseif ($nome -eq 'Câmera') { $x = $cameraDela }
        $par[$nome] = $x; $x
    }
    $faltam = New-Object System.Collections.ArrayList   # fontes do modelo que ela ainda não tem
    $liga = { param($it) # nome e identificação certos para um item do modelo
        $nome = Pega $it 'name'; $x = & $acha $nome
        if ($x) { , @((No $it 'name'), $x.m['name'].v); $u = No $x 'uuid'; if ($u) { , @((No $it 'source_uuid'), $u.v) } }
        elseif (-not $faltam.Contains($nome)) { [void]$faltam.Add($nome); foreach ($y in $(if (No $fonteModelo[$nome] 'settings', 'items') { (No $fonteModelo[$nome] 'settings', 'items').l })) { [void](& $liga $y) } }
    }
    $escreve = { param($it, $num, $ve) $z = @(& $liga $it); $z += , @($it.m['id'], "$num"); if ($ve) { $z += , @($it.m['visible'], $ve) }; Pedaco $it $z }

    # 3. cada cena do modelo
    $velhos = @{}; $ordem = No $r 'scene_order'; $nasOrdem = @{}
    foreach ($cm in $cenasModelo) {
        $nomeCena = Pega $cm 'name'; $v = $nomeCena.Substring(0, 1); $itensM = (No $cm 'settings', 'items').l; $cena = & $acha $nomeCena
        if (-not $cena) {
            if ($nomeCena -like '* React') { # a cena de react entra depois da conversa
                foreach ($it in $itensM) { [void](& $liga $it) }; if (-not $faltam.Contains($nomeCena)) { [void]$faltam.Add($nomeCena) }; $p.soltou = $true
                $antes = $null; $conv = & $acha "$v · Conversa"; if ($ordem -and $ordem.l) { foreach ($o in $ordem.l) { if ($conv -and (Pega $o 'name') -eq (Pega $conv 'name')) { $antes = $o } }; if (-not $antes -and $ordem.l.Count) { $antes = $ordem.l[$ordem.l.Count - 1] } }
                if ($antes) { $nasOrdem[$antes.f] = [string]$nasOrdem[$antes.f] + ',{"name":' + (Texto $nomeCena) + '}' }
            }
            continue
        }
        $itens = No $cena 'settings', 'items'; if (-not $itens -or -not $itens.l) { continue }
        $arte = $null; foreach ($it in $itens.l) { $f = & $fonteDe $it; if ($f -and (Arquivo $f) -match $desenho) { $arte = $it; break } }
        $musicaM = $null; $avisosM = $null; foreach ($it in $itensM) { $n = Pega $it 'name'; if ($n -like 'Música *') { $musicaM = $it } elseif ($n -eq 'Avisos') { $avisosM = $it } }
        if (-not $arte -and ($temMusica -or -not $musicaM)) { continue }
        $num = 0; foreach ($it in $itens.l) { $num = [Math]::Max($num, [int](Pega $it 'id')) }
        $novo = New-Object System.Collections.ArrayList; $pos = $false
        $poeMusica = { if ($musicaM -and -not $temMusica -and -not $pos) { $num++; [void]$novo.Add((& $escreve $musicaM $num)) } }
        foreach ($it in $itens.l) {
            $f = & $fonteDe $it; $a = if ($f) { Arquivo $f } else { '' }; $preso = (Pega $it 'locked') -eq 'true'; $ve = (No $it 'visible').v; $texto = $txt.Substring($it.i, $it.f - $it.i)
            $ehAvisos = Mesmo $f (& $acha 'Avisos')
            if ($ehAvisos -and -not $pos) { . $poeMusica; $pos = $true }   # a música fica embaixo dos avisos, para eles nunca ficarem tapados
            if (-not $arte) { [void]$novo.Add($texto); continue }
            if (Mesmo $it $arte) { # no lugar do desenho, as peças
                $velhos[(Pega $f 'name')] = $f
                foreach ($m in $itensM) { $n = Pega $m 'name'; if ($n -match '^[AB] · ') { $num++; [void]$novo.Add((& $escreve $m $num)) } }
            } elseif ($nomeCena -match 'Jogo|Conversa' -and (Mesmo $f (& $acha 'Câmera'))) { }   # agora mora dentro do grupo da câmera
            elseif ($nomeCena -match 'Conversa' -and (Mesmo $f (& $acha "Chat $v"))) { }          # e o chat, dentro do dele
            elseif ($preso -and $a -match '/cenas/musica(-jogo)?\.html$' -and $musicaM) { [void]$novo.Add((& $escreve $musicaM (Pega $it 'id') $ve)) }
            elseif ($preso -and $ehAvisos -and $avisosM) { [void]$novo.Add((& $escreve $avisosM (Pega $it 'id') $ve)) }
            else { [void]$novo.Add($texto) }   # o que é dela, ou que ela já mudou de lugar
        }
        if (-not $pos) { . $poeMusica }
        $p.trocas += , @($itens, ('[' + ($novo -join ',') + ']')); if ($arte) { $p.soltou = $true }
        $cont = No $cena 'settings', 'id_counter'; if ($cont) { $p.trocas += , @($cont, "$num") }
    }
    if ($nasOrdem.Count) { foreach ($k in $nasOrdem.Keys) { $p.trocas += , @(@{ i = $k; f = $k }, $nasOrdem[$k]) } }

    # 4. as fontes que faltam: ocupam o lugar dos desenhos que ninguém usa mais; o resto vai para o fim da lista
    $novasF = @(); $novosG = @()
    foreach ($n in $faltam) {
        $m = $fonteModelo[$n]; $z = @(); $sub = No $m 'settings', 'items'
        if ($sub) { foreach ($it in $sub.l) { $z += @(& $liga $it) } }
        $t = (Pedaco $m $z).Replace('@@PASTA@@', $raizJson).Replace('@@CAMERA@@', '')
        if ((Pega $m 'id') -eq 'group') { $novosG += $t } else { $novasF += $t }
    }
    foreach ($n in @($velhos.Keys)) {
        $usos = 0; foreach ($f in $dela) { $s = No $f 'settings', 'items'; if ($s) { foreach ($it in $s.l) { if (Mesmo (& $fonteDe $it) $velhos[$n]) { $usos++ } } } }
        if ($usos -le 1 -and $novasF.Count -gt 0) { $p.trocas += , @($velhos[$n], $novasF[0]); $novasF = @($novasF | Select-Object -Skip 1) }
    }
    if ($novasF.Count) { $ult = $lista.l[$lista.l.Count - 1]; $p.trocas += , @(@{ i = $ult.f; f = $ult.f }, (',' + ($novasF -join ','))) }
    if ($novosG.Count) {
        $g = $novosG -join ','
        if ($grupos -and $grupos.l -and $grupos.l.Count) { $u = $grupos.l[$grupos.l.Count - 1]; $p.trocas += , @(@{ i = $u.f; f = $u.f }, ",$g") }
        elseif ($grupos) { $p.trocas += , @($grupos, "[$g]") }
        else { $p.trocas += , @(@{ i = $r.i + 1; f = $r.i + 1 }, "`"groups`":[$g],") }
    }
    $p
}

try {
    if (-not (Test-Path -LiteralPath (Join-Path $origem 'musica/musica.ps1'))) { throw 'As peças não estão aqui. Extraia o ZIP inteiro numa pasta e abra o ATUALIZAR de dentro dela.' }
    if (-not $PastaObs) { $PastaObs = Join-Path $env:APPDATA 'obs-studio' }
    $dir = Join-Path $PastaObs 'basic/scenes'
    $txtModelo = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'cenas.json'), [Text.Encoding]::UTF8); $modelo = Le $txtModelo
    $fonteModelo = New-Object 'System.Collections.Generic.Dictionary[string,object]'; $cenasModelo = @()
    foreach ($f in @((No $modelo 'sources').l) + @((No $modelo 'groups').l)) { $fonteModelo[(Pega $f 'name')] = $f; if ((Pega $f 'id') -eq 'scene') { $cenasModelo += $f } }
    # os arquivos que as cenas usam, tirados do próprio modelo
    $arquivos = @([regex]::Matches($txtModelo, '@@PASTA@@/([^"]+)') | ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ -match '/(pecas|cenas)/' } | Select-Object -Unique) + 'musica/musica.ps1'
    foreach ($a in $arquivos) { if (-not (Test-Path -LiteralPath (Join-Path $origem $a))) { throw "Falta o arquivo $a. Extraia o ZIP inteiro de novo." } }

    $planos = @(Colecoes ${function:Planeja})
    if ($planos.Count -eq 0) { Diz '  Cenas: não achei as do pacote no OBS. Rode antes o INSTALAR-NO-OBS do pacote completo.' 'Yellow'; Espera "`nAperte Enter para fechar"; exit 0 }
    if ($planos | Where-Object { $_.trocas.Count -gt 0 }) { if (Aberto) { FechaObs; $planos = @(Colecoes ${function:Planeja}) } }
    $novasCenas = @{}; $soltou = $false; foreach ($p in $planos) { if ($p.trocas.Count -gt 0) { $novasCenas[$p.arq] = Aplica $p; if ($p.soltou) { $soltou = $true } } }
    foreach ($r in ($planos | ForEach-Object { $_.raiz } | Select-Object -Unique)) { foreach ($a in $arquivos) { Copia (Join-Path $origem $a) "$r/$a" } }
    GravaCenas $novasCenas
    if ($soltou) { Diz '  Peças soltas, câmera e música menores, cena React: pronto.' 'Green' } else { Diz '  Cenas: já estavam em dia.' 'Green' }

    $raiz = $planos[0].raiz; $leitor = "$raiz/musica/musica.ps1"; $atalho = $null
    if (-not $Teste) {
        $programa = AchaObs; $atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) "Live $canal.lnk"
        if ($programa) { FazAtalho $atalho $programa $raiz.Replace('/', '\') } else { $atalho = $null; Diz '  Não achei o programa do OBS para arrumar o atalho.' 'Yellow' }
    }
    $mais = @{}; if ($Simula) { $mais.Simula = $Simula }
    try { & $leitor -Mostra @mais } catch { Diz "  Spotify: não consegui ler ($($_.Exception.Message))" 'Yellow' }

    Diz "`nPRONTO`n" 'Green'
    Diz '  Para mudar uma peça de lugar: clique nela na imagem do OBS e arraste. Pelos cantos, muda o tamanho.'
    Diz '  Na cena React, dê dois cliques em "Janela do react" e escolha a janela do vídeo.'
    Diz "  Abra o OBS sempre pelo atalho `"Live $canal`" da área de trabalho: é ele que liga o cartão da música."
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
