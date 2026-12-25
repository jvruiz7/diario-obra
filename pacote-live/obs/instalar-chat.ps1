# Põe o chat novo no OBS. Procura o chat nas cenas do pacote e troca só ele; o resto das cenas fica igual, letra por letra.
# Serve para quem tem o chat antigo da Kick, uma versão anterior deste chat ou apagou a fonte. -Teste e as pastas servem para conferir sem tocar no OBS.
param([string]$PastaObs, [string]$Destino, [string]$Processo = 'obs64', [switch]$Teste)
$ErrorActionPreference = 'Stop'
$canal = '@@CANAL@@'; $colecao = "Live $canal"
$origem = Split-Path -Parent $PSScriptRoot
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
function QualVersao($nome, $arq) { # a versão A ou B, pelo nome da fonte, da pasta ou pelo próprio arquivo antigo
    if ($arq -match '/([AB])/cenas/[^/]*$') { return $Matches[1].ToUpper() }
    if ($arq -match 'chat-([AB])[^/]*$') { return $Matches[1].ToUpper() }
    if ($nome -match '^Chat ([AB])\b') { return $Matches[1].ToUpper() }
    if ((Test-Path -LiteralPath $arq) -and [IO.File]::ReadAllText($arq) -match '<body class="B"') { return 'B' }
    'A'
}
function Ajustes($raiz, $v, $larg, $alt) { '{"is_local_file":true,"local_file":' + (Texto "$raiz/$v/cenas/chat.html") + ",`"width`":$larg,`"height`":$alt,`"css`":`"`"}" }
function Fonte($nome, $id, $ajustes) {
    '{"name":' + (Texto $nome) + ",`"uuid`":`"$id`",`"id`":`"browser_source`",`"versioned_id`":`"browser_source`",`"settings`":$ajustes," +
    '"mixers":255,"sync":0,"flags":0,"volume":1.0,"balance":0.5,"enabled":true,"muted":false,"monitoring_type":0,"hotkeys":{},"private_settings":{"mixer_hidden":true}}'
}

# lê uma coleção de cenas e diz o que precisa mudar nela
function Planeja($arq) {
    $txt = [IO.File]::ReadAllText($arq, [Text.Encoding]::UTF8)
    $r = Le $txt; $p = @{ arq = $arq; txt = $txt; trocas = @(); destinos = @{}; raiz = $null; achou = $false }
    $lista = No $r 'sources'; if (-not $lista -or -not $lista.l -or $lista.l.Count -eq 0) { return $p }
    $nomes = @{}; $velhas = @(); $cenas = @()
    foreach ($f in $lista.l) {
        $nome = Pega $f 'name'; $nomes[$nome] = 1; $arqf = [string](Pega $f 'settings', 'local_file')
        if (-not $p.raiz -and $arqf -match '^(.+)/[AB]/(telas|cenas)/[^/]+$') { $p.raiz = $Matches[1] }
        if ($f.m.ContainsKey('id') -and (Pega $f 'id') -eq 'browser_source') {
            if ((Pega $f 'settings', 'is_local_file') -eq 'true') {
                if ($arqf -match '(^|/)chat[^/]*\.html$') { $p.destinos[$arqf] = QualVersao $nome $arqf; $p.achou = $true }
            } elseif ($nome -eq 'Chat da Kick') { $velhas += $f }
        }
        if (No $f 'settings', 'items') { $cenas += $f }
    }
    $g = No $r 'groups'; if ($g -and $g.l) { foreach ($f in $g.l) { if (No $f 'settings', 'items') { $cenas += $f } } }
    if (-not $p.raiz) { if ($velhas.Count -eq 0) { return $p }; $p.raiz = $pastaPadrao }
    $livre = { param($n) $x = $n; $k = 2; while ($nomes.ContainsKey($x)) { $x = "$n $k"; $k++ }; $nomes[$x] = 1; $x }

    if ($velhas.Count -gt 0) {
        # a página de chat da Kick vira o chat A; as cenas B ganham uma fonte própria no mesmo lugar
        $v = $velhas[0]; $id = Pega $v 'uuid'; $nomeV = Pega $v 'name'; $nA = & $livre 'Chat A'; $nB = & $livre 'Chat B'; $idB = [guid]::NewGuid().ToString()
        $larg = Pega $v 'settings', 'width'; $alt = Pega $v 'settings', 'height'; if (-not $larg) { $larg = 426 }; if (-not $alt) { $alt = 791 }
        $p.trocas += , @((No $v 'name'), (Texto $nA)); $p.trocas += , @((No $v 'settings'), (Ajustes $p.raiz 'A' $larg $alt))
        $ult = $lista.l[$lista.l.Count - 1]; $p.trocas += , @(@{ i = $ult.f; f = $ult.f }, (',' + (Fonte $nB $idB (Ajustes $p.raiz 'B' $larg $alt))))
        foreach ($c in $cenas) {
            $ehB = (Pega $c 'name') -match '^B\b'
            foreach ($it in (No $c 'settings', 'items').l) {
                $idIt = Pega $it 'source_uuid'
                if (($idIt -and $id -and $idIt -eq $id) -or (-not $idIt -and (Pega $it 'name') -eq $nomeV)) {
                    if ($ehB) { $p.trocas += , @((No $it 'name'), (Texto $nB)); if ($idIt) { $p.trocas += , @((No $it 'source_uuid'), "`"$idB`"") } }
                    else { $p.trocas += , @((No $it 'name'), (Texto $nA)) }
                }
            }
        }
    } elseif (-not $p.achou) {
        # a fonte do chat foi apagada: volta para as cenas de conversa, no lugar da moldura
        $ult = $lista.l[$lista.l.Count - 1]; $novas = ''
        foreach ($c in $cenas) {
            if ((Pega $c 'name') -notmatch '^([AB]) . Conversa$') { continue }
            $v = $Matches[1].ToUpper(); $itens = No $c 'settings', 'items'; $nome = & $livre "Chat $v"; $id = [guid]::NewGuid().ToString(); $num = 0
            foreach ($it in $itens.l) { $num = [Math]::Max($num, [int](Pega $it 'id')) }; $num++
            $item = '{"name":' + (Texto $nome) + ",`"source_uuid`":`"$id`",`"visible`":true,`"locked`":true,`"rot`":0.0,`"pos`":{`"x`":1424.0,`"y`":172.0},`"scale`":{`"x`":1.0,`"y`":1.0},`"align`":5," +
                "`"bounds_type`":0,`"bounds_align`":0,`"bounds`":{`"x`":0.0,`"y`":0.0},`"crop_left`":0,`"crop_top`":0,`"crop_right`":0,`"crop_bottom`":0,`"id`":$num,`"group_item_backup`":false," +
                '"scale_filter":"disable","blend_method":"default","blend_type":"normal","show_transition":{"duration":0},"hide_transition":{"duration":0},"private_settings":{}}'
            if ($itens.l.Count -gt 0) { $item = ",$item" }
            $p.trocas += , @(@{ i = $itens.f - 1; f = $itens.f - 1 }, $item)
            $cont = No $c 'settings', 'id_counter'; if ($cont) { $p.trocas += , @($cont, "$num") }
            $novas += ',' + (Fonte $nome $id (Ajustes $p.raiz $v 426 791))
        }
        if ($novas) { $p.trocas += , @(@{ i = $ult.f; f = $ult.f }, $novas) }
    }
    if ($p.trocas.Count -gt 0) { foreach ($v in 'A', 'B') { $p.destinos["$($p.raiz)/$v/cenas/chat.html"] = $v }; $p.achou = $true }
    $p
}
function Aplica($p) {
    $t = $p.txt
    foreach ($x in ($p.trocas | Sort-Object -Property { $_[0].i } -Descending)) { $t = $t.Substring(0, $x[0].i) + $x[1] + $t.Substring($x[0].f) }
    [void]($t | ConvertFrom-Json)   # se algo saiu errado, para aqui, antes de gravar
    $t
}
function Aberto { [bool](Get-Process $Processo -ErrorAction SilentlyContinue) }

try {
    Diz "`n  CHAT NOVO DA LIVE  -  kick.com/$canal`n" 'Cyan'
    foreach ($v in 'A', 'B') { if (-not (Test-Path -LiteralPath (Join-Path $origem "$v/cenas/chat.html"))) { throw 'O chat não está aqui. Extraia o ZIP inteiro numa pasta e abra o INSTALAR-CHAT de dentro dela.' } }
    if (-not $PastaObs) { $PastaObs = Join-Path $env:APPDATA 'obs-studio' }
    if (-not $Destino) { $Destino = Join-Path ([Environment]::GetFolderPath('MyVideos')) $colecao }
    $pastaPadrao = $Destino.Replace('\', '/')
    $dir = Join-Path $PastaObs 'basic/scenes'
    $olha = { @(if (Test-Path -LiteralPath $dir) { Get-ChildItem -LiteralPath $dir -Filter '*.json' | Where-Object { $_.Extension -eq '.json' } | ForEach-Object { $x = $_; try { Planeja $x.FullName } catch { Diz "Pulei $($x.Name): o OBS também não consegue ler esse arquivo." 'Yellow' } } | Where-Object { $_.achou } }) }

    # 1. o que tem no OBS. Para mudar as cenas ele precisa estar fechado, senão grava por cima ao sair
    $planos = @(& $olha)
    $estavaAberto = Aberto
    if (($planos | Where-Object { $_.trocas.Count -gt 0 }) -and $estavaAberto) {
        if ($Teste) { Diz 'OBS aberto: não mudei nada.' 'Yellow'; exit 2 }
        while (Aberto) { Diz 'O OBS está aberto. Se estiver em live, termine antes. Depois feche o OBS.' 'Yellow'; Espera 'Fechou? Aperte Enter' }
        Start-Sleep -Seconds 1; $planos = @(& $olha); $estavaAberto = $false
    }

    # 2. os arquivos do chat, guardando o antigo
    $destinos = @{}; foreach ($p in $planos) { foreach ($d in $p.destinos.Keys) { $destinos[$d] = $p.destinos[$d] } }
    if ($destinos.Count -eq 0) { foreach ($v in 'A', 'B') { $destinos["$pastaPadrao/$v/cenas/chat.html"] = $v } }
    $novasCenas = @{}; foreach ($p in $planos) { if ($p.trocas.Count -gt 0) { $novasCenas[$p.arq] = Aplica $p } }
    foreach ($d in $destinos.Keys) {
        $de = (Resolve-Path -LiteralPath (Join-Path $origem "$($destinos[$d])/cenas/chat.html")).ProviderPath
        if (Test-Path -LiteralPath $d) {
            if ((Get-FileHash -LiteralPath $d).Hash -eq (Get-FileHash -LiteralPath $de).Hash) { continue }
            Copy-Item -LiteralPath $d -Destination "$d.antes-$hora"
        } else { [void](New-Item -ItemType Directory -Force -Path (Split-Path -Parent $d)) }
        Copy-Item -LiteralPath $de -Destination $d -Force
    }

    # 3. as cenas, guardando uma cópia de antes
    foreach ($a in $novasCenas.Keys) { Copy-Item -LiteralPath $a -Destination "$a.antes-$hora"; [IO.File]::WriteAllText($a, $novasCenas[$a], $semBom) }

    if ($planos.Count -eq 0) {
        Diz 'Copiei o chat, mas não achei as cenas do pacote no OBS.' 'Yellow'
        Diz "`nPara pôr à mão: no OBS, em Fontes, clique em + > Navegador, marque `"Arquivo local`" e escolha"
        Diz "  $pastaPadrao/A/cenas/chat.html" 'Cyan'
        Diz 'Largura 426, altura 791.'
        Espera "`nAperte Enter para fechar"; exit 0
    }
    Diz "PRONTO`n" 'Green'
    Diz '  O chat novo está nas cenas "A · Conversa" e "B · Conversa".'
    if ($novasCenas.Count -gt 0) { Diz "  Guardei uma cópia das cenas de antes em:`n  $dir" }
    if ($estavaAberto) { Diz "`n  O OBS está aberto. Para aparecer agora: botão direito no Chat > Propriedades >`n  `"Atualizar cache da página atual`". Ou feche e abra o OBS." 'Yellow' }
    Diz "`nPara ver funcionando: abra uma dessas cenas e escreva !levelup no seu chat da Kick." 'Cyan'
    if (-not $Teste) {
        $atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) "$colecao.lnk"
        if (-not $estavaAberto -and (Test-Path -LiteralPath $atalho)) { if ((Read-Host "`nAbrir o OBS agora? (S/N)") -match '^[sS]') { Start-Process -FilePath $atalho } }
        else { Espera "`nAperte Enter para fechar" }
    }
} catch {
    Diz "`nNão deu certo: $($_.Exception.Message)" 'Red'
    Diz 'Mande uma foto desta tela que eu resolvo.'
    if ($Teste) { Diz $_.ScriptStackTrace; exit 1 }
    Espera "`nAperte Enter para fechar"; exit 1
}
