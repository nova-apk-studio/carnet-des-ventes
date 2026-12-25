# Robot de collecte : ventes de bijoux du Credit Municipal de Paris + cours de rachat.
# Compatible Windows PowerShell 5.1 (PC) et PowerShell 7 (GitHub Actions).
# Fichier volontairement sans accents (PowerShell 5.1 lit les scripts en ANSI).
#
#   update.ps1                      -> decouvre et met a jour les ventes
#   update.ps1 -Sales 261120000     -> force la collecte d'une ou plusieurs ventes
#   update.ps1 -PricesOnly          -> met a jour uniquement les cours
#
# N'utilise aucune adresse contenant "?" (interdites par le robots.txt des deux sites).
param(
    [string[]]$Sales = @(),
    [switch]$PricesOnly,
    [int]$DelayMs = 350
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$root     = Split-Path -Parent $PSScriptRoot
$dataDir  = Join-Path $root 'data'
$salesDir = Join-Path $dataDir 'sales'
New-Item -ItemType Directory -Force $salesDir | Out-Null
$base = 'https://www.creditmunicipal.fr'
$catalog = "$base/ventes-aux-encheres/catalogue-des-ventes"
$utf8 = New-Object Text.UTF8Encoding($false)

function Get-Page([string]$url) {
    for ($try = 1; $try -le 3; $try++) {
        try {
            $w = New-Object Net.WebClient
            $w.Encoding = [Text.Encoding]::UTF8
            $w.Headers['User-Agent'] = 'Mozilla/5.0 (compatible; suivi-ventes)'
            $w.Headers['Accept-Language'] = 'fr-FR,fr;q=0.9'
            $html = $w.DownloadString($url)
            Start-Sleep -Milliseconds $DelayMs
            return $html
        } catch {
            if ("$_" -match '404') { return $null }
            if ($try -eq 3) { Write-Warning "Echec : $url ($($_.Exception.Message))"; return $null }
            Start-Sleep -Seconds (2 * $try)
        }
    }
}

function ConvertTo-Text([string]$html) {
    $t = $html -replace '(?i)<br\s*/?>', ' ' -replace '(?s)<[^>]+>', ' '
    $t = [Net.WebUtility]::HtmlDecode($t)
    return ($t -replace '\s+', ' ').Trim()
}

function ConvertTo-Amount([string]$s) {
    $d = $s -replace '[^\d,\.]', '' -replace ',', '.'
    if ($d -eq '') { return $null }
    return [double]::Parse($d, [Globalization.CultureInfo]::InvariantCulture)
}

function Read-Json([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    return [IO.File]::ReadAllText($path, $utf8) | ConvertFrom-Json
}

function Save-Json($obj, [string]$path) {
    [IO.File]::WriteAllText($path, (ConvertTo-Json -InputObject $obj -Depth 8 -Compress), $utf8)
}

# ---------------------------------------------------------------- pieces et lingots d'or
# Cle commune aux deux sites : "franc:20", "souverain:1", "lingot:100"...
function Get-CoinKey([string]$name) {
    $n = [Net.WebUtility]::HtmlDecode($name).Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', ''
    $n = ($n.ToLowerInvariant() -replace '\s+', ' ').Trim()
    if ($n -match 'argent|platine|plaquette|combibar|epargn') { return $null }
    if ($n -match '^lingot(?:in)? (?:or )?(\d[\d ]*(?:[.,]\d+)?) ?(kg|g|oz|once)\b') {
        $w = [double]($matches[1].Replace(' ', '').Replace(',', '.'))
        if ($matches[2] -eq 'kg') { $w *= 1000 } elseif ($matches[2] -ne 'g') { $w *= 31.1 }
        return "lingot:$w"
    }
    if ($n -match '^union latine') { return 'franc:20' }
    if ($n -match '^(5|10|20|40|50|100) ?(?:fr|francs?)\b') { return "franc:$($matches[1])" }
    if ($n -match '^1/2 souverain') { return 'souverain:0.5' }
    if ($n -match '^souverain') { return 'souverain:1' }
    if ($n -match '^(1|4) ducats?\b') { return "ducat:$($matches[1])" }
    if ($n -match '^(5|10|20) ?(?:\$|dollars?)') { return "dollar:$($matches[1])" }
    if ($n -match '^(20|40) lire') { return "lire:$($matches[1])" }
    if ($n -match '^50 pesos') { return 'peso:50' }
    if ($n -match '^(10|20) marks?\b') { return "mark:$($matches[1])" }
    if ($n -match '^10 florins') { return 'florin:10' }
    if ($n -match '^5 roubles') { return 'rouble:5' }
    if ($n -match '^(1 oz )?krugerrand') { return 'krugerrand:1' }
    return $null
}

function Add-CoinQuote($table, [string]$site, [string]$name, [string]$price) {
    $key = Get-CoinKey $name
    $value = ConvertTo-Amount ([Net.WebUtility]::HtmlDecode($price))
    if (-not $key -or -not $value) { return }
    if (-not $table.ContainsKey($key)) { $table[$key] = @{} }
    # plusieurs variantes d'une meme piece : on garde la moins chere
    if (-not $table[$key].ContainsKey($site) -or $value -lt $table[$key][$site]) { $table[$key][$site] = $value }
}

function Get-CoinPrices([double]$gold24) {
    $table = @{}
    foreach ($page in 'pieces-d-or-d-investissement', 'pieces-d-or-modernes', 'lingots-lingotins') {
        $html = Get-Page "https://changevivienne.com/or/$page"
        if (-not $html) { continue }
        foreach ($row in @($html -split 'class="cv-table-row"' | Select-Object -Skip 1)) {
            $name = [regex]::Match($row, 'class="cv-product-name"[^>]*>\s*([^<]+?)\s*<').Groups[1].Value
            $price = [regex]::Match($row, 'class="cv-price-sell"[^>]*>\s*([^<]+?)\s*<').Groups[1].Value
            Add-CoinQuote $table 'changevivienne' $name $price
        }
    }
    $html = Get-Page 'https://www.acheter-or-argent.fr/tableau-interactif-achat-vente/'
    if ($html) {
        foreach ($row in @($html -split '<tr data-cherche="' | Select-Object -Skip 1)) {
            if (-not ($row -split '"')[0].Contains('(or)')) { continue }
            $name = [regex]::Match($row, 'class="aoa-tav-lien"[^>]*>\s*([^<]+?)\s*<').Groups[1].Value
            $price = [regex]::Match($row, 'data-rachat="[^"]*"[^>]*>\s*([^<]+?)\s*<').Groups[1].Value
            Add-CoinQuote $table 'acheter-or-argent' $name $price
        }
    }
    # Poids d'or fin attendu, pour ecarter une valeur aberrante
    $fine = @{ 'franc:5' = 1.45; 'franc:10' = 2.9; 'franc:20' = 5.81; 'franc:40' = 11.61; 'franc:50' = 14.52; 'franc:100' = 29.03
        'souverain:1' = 7.32; 'souverain:0.5' = 3.66; 'ducat:1' = 3.44; 'ducat:4' = 13.76; 'dollar:5' = 7.52; 'dollar:10' = 15.05; 'dollar:20' = 30.09
        'lire:20' = 5.81; 'lire:40' = 11.61; 'peso:50' = 37.5; 'mark:10' = 3.58; 'mark:20' = 7.17; 'florin:10' = 6.06; 'rouble:5' = 3.87; 'krugerrand:1' = 31.1 }
    $coins = [ordered]@{}
    foreach ($key in @($table.Keys | Sort-Object)) {
        $grams = if ($key -like 'lingot:*') { [double]$key.Substring(7) } else { $fine[$key] }
        if (-not $grams) { continue }
        $quotes = [ordered]@{}
        foreach ($site in @($table[$key].Keys | Sort-Object)) {
            $ratio = $table[$key][$site] / ($grams * $gold24)
            if ($ratio -gt 0.85 -and $ratio -lt 1.4) { $quotes[$site] = $table[$key][$site] }
        }
        if ($quotes.Count) {
            $min = ($quotes.Values | Measure-Object -Minimum).Minimum
            $coins[$key] = [ordered]@{ price = $min; source = @($quotes.Keys | Where-Object { $quotes[$_] -eq $min })[0]; quotes = $quotes }
        }
    }
    return $coins
}

# ---------------------------------------------------------------- cours de rachat
function Update-Prices {
    $path = Join-Path $dataDir 'prices.json'
    $html = Get-Page 'https://changevivienne.com/rachat-bijoux'
    if (-not $html) { Write-Warning 'Cours indisponibles : anciens cours conserves.'; return }
    $text = (ConvertTo-Text ($html -replace '(?s)<(script|style|svg).*?</\1>', ' ')).Replace([string][char]0x00A0, ' ')
    $euro = [string][char]0x20AC
    $gold = [ordered]@{}
    foreach ($k in '9', '14', '18', '22', '24') {
        $m = [regex]::Match($text, "(?<!\d)${k}K\s+(\d+[\.,]\d+)\s*$euro")
        if ($m.Success) { $gold[$k] = ConvertTo-Amount $m.Groups[1].Value }
    }
    # Controle de coherence : les 5 titres presents et croissants avec le carat
    $v = @($gold.Values)
    if ($v.Count -ne 5 -or -not ($v[0] -lt $v[1] -and $v[1] -lt $v[2] -and $v[2] -lt $v[3] -and $v[3] -lt $v[4]) -or $v[0] -lt 5) {
        Write-Warning 'Page des cours non reconnue : anciens cours conserves.'; return
    }
    $old = Read-Json $path
    $silver = $null
    $m = [regex]::Match($text, "Argent\s*:\s*([\d\.]+)\s*$euro\s*/\s*kg")
    if ($m.Success) { $silver = [Math]::Round((ConvertTo-Amount $m.Groups[1].Value) / 1000, 3) }
    elseif ($old) { $silver = $old.silver }
    $coins = Get-CoinPrices $gold['24']
    if (-not $coins.Count) { Write-Warning 'Cours des pieces indisponibles : anciens cours conserves.'; if ($old) { $coins = $old.coins } }
    Save-Json ([ordered]@{
        updated = (Get-Date).ToUniversalTime().ToString('s') + 'Z'
        source  = 'changevivienne.com/rachat-bijoux'
        gold    = $gold
        silver  = $silver
        coins   = $coins
    }) $path
    Write-Host "Cours : 18K = $($gold['18']) EUR/g"
}

# ---------------------------------------------------------------- ventes
function Find-Sales {
    $html = Get-Page "$catalog/"
    $found = @()
    if (-not $html) { return $found }
    $parts = $html -split 'class="card card--sale'
    for ($i = 1; $i -lt $parts.Count; $i++) {
        $p = $parts[$i]
        $title = ConvertTo-Text ([regex]::Match($p, '(?s)<div class="card__title">\s*<h2[^>]*>(.*?)</h2>').Groups[1].Value)
        $code = [regex]::Match($p, 'catalogue-des-ventes/(?:ventes-passees/)?(\d{9})/').Groups[1].Value
        if ($code -and $title -match "BIJOU|MONNAIE|JOAILL|HORLOG|MONTRE|MAROQUIN|HERMES|VUITTON|CHANEL|\bD\s*\W\s*OR\b") { $found += $code }
    }
    return @($found | Select-Object -Unique)
}

# Dernieres ventes passees d'objets de marque : leurs adjudications servent de references de prix.
function Find-References {
    $html = Get-Page "$catalog/resultat-des-ventes/"
    if (-not $html) { return @() }
    $rx = 'catalogue-des-ventes/(?:ventes-passees/)?(\d{9})/"[^>]*>\s*([^<]{3,60})<'
    $seen = @{}; $found = @()
    foreach ($m in [regex]::Matches($html, $rx)) {
        $code = $m.Groups[1].Value; $title = $m.Groups[2].Value
        $type = [regex]::Match($title, 'JOAILL|HORLOG|MAROQUIN|HERMES|VUITTON|CHANEL').Value
        if (-not $type -or $seen.ContainsKey($code)) { continue }
        $seen[$code] = 1
        if (-not $seen.ContainsKey($type)) { $seen[$type] = 0 }
        if ($seen[$type] -lt 2) { $seen[$type]++; $found += $code }
    }
    return $found
}

function Get-SaleRoot([string]$code) {
    foreach ($u in "$catalog/$code/", "$catalog/ventes-passees/$code/") {
        $h = Get-Page $u
        if ($h -and $h -match "catalogue-des-ventes/(?:ventes-passees/)?$code/[a-z0-9]") { return @{ url = $u; html = $h } }
    }
    return $null
}

function ConvertFrom-LotPage([string]$html, [string]$url, [string]$code) {
    $num = ConvertTo-Text ([regex]::Match($html, '(?s)<span class="lot__number[^"]*">(.*?)</span>').Groups[1].Value)
    $num = ($num -replace '^\D+', '').Trim()
    if (-not $num) { return $null }
    $title = ConvertTo-Text ([regex]::Match($html, '(?s)<h1 class="lot__title[^"]*">(.*?)</h1>').Groups[1].Value)
    $est = ConvertTo-Text ([regex]::Match($html, '(?s)<div class="lot__estimation">(.*?)</div>').Groups[1].Value)
    $min = $null; $max = $null
    $m = [regex]::Match($est, ':\s*([\d\s\.,]+?)\s*(?:/\s*([\d\s\.,]+?))?\s*\p{Sc}')
    if ($m.Success) {
        $min = ConvertTo-Amount $m.Groups[1].Value
        if ($m.Groups[2].Success) { $max = ConvertTo-Amount $m.Groups[2].Value }
    }
    $desc = ConvertTo-Text ([regex]::Match($html, '(?s)<div class="lot__description">(?:\s*<span[^>]*>.*?</span>)?(.*?)</div>').Groups[1].Value)
    $adj = $null
    $prices = ConvertTo-Text ([regex]::Match($html, '(?s)<div class="lot__prices">(.*?)</div>').Groups[1].Value)
    $m = [regex]::Match($prices, '(?i)adjug\D*([\d\s\.,]+)')
    if ($m.Success) { $adj = ConvertTo-Amount $m.Groups[1].Value }
    $images = @([regex]::Matches($html, "class=`"lot__zoom`"[^>]*data-src=`"[^`"]*?/app/uploads/sales/$code/images/([^`"]+)`"") |
        ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    return [ordered]@{
        n = $num; title = $title; estMin = $min; estMax = $max; desc = $desc
        adj = $adj; images = $images; url = $url
    }
}

function Update-Sale([string]$code, [bool]$force) {
    $path = Join-Path $salesDir "$code.json"
    $old = Read-Json $path
    $today = (Get-Date).Date
    if ($old -and -not $force -and $old.date) {
        $d = ([datetime]$old.date).Date
        # vente passee dont les resultats ont deja ete releves (ou trop ancienne) : rien a faire
        if ($d -lt $today -and ($old.resultsDone -or ($today - $d).Days -gt 15)) { return }
    }
    $rootPage = Get-SaleRoot $code
    if (-not $rootPage) { Write-Warning "Vente $code introuvable."; return }
    $linkRx = [regex]"href=`"($([regex]::Escape($base))/ventes-aux-encheres/catalogue-des-ventes/(?:ventes-passees/)?$code/[a-z0-9][^`"?#]*)`""
    $queue = New-Object 'System.Collections.Generic.Queue[string]'
    $seen = @{}
    foreach ($m in $linkRx.Matches($rootPage.html)) {
        $u = $m.Groups[1].Value
        if (-not $seen.ContainsKey($u)) { $seen[$u] = 1; $queue.Enqueue($u) }
    }
    $lots = @{}
    $date = $null; $expo = $null; $saleTitle = $null
    while ($queue.Count -gt 0 -and $seen.Count -lt 1500) {
        $u = $queue.Dequeue()
        $html = Get-Page $u
        if (-not $html) { continue }
        $lot = ConvertFrom-LotPage $html $u $code
        if ($lot) { $lots[$lot.n] = $lot }
        if (-not $date) {
            $times = @([regex]::Matches($html, '(?s)<time[^>]*class="text-icon[^"]*"[^>]*datetime="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
            if ($times.Count) {
                $date = @($times | Where-Object { $_ -notmatch '/' })[-1]
                $expo = @($times | Where-Object { $_ -match '/' })[0]
            }
            $saleTitle = ConvertTo-Text ([regex]::Match($html, "<a href=`"[^`"]*/$code/`">([^<]+)</a>").Groups[1].Value)
        }
        foreach ($m in $linkRx.Matches($html)) {
            $v = $m.Groups[1].Value
            if (-not $seen.ContainsKey($v)) { $seen[$v] = 1; $queue.Enqueue($v) }
        }
        if ($lots.Count % 25 -eq 0) { Write-Host "  $code : $($lots.Count) lots..." }
    }
    if ($lots.Count -eq 0) { Write-Warning "Vente $code : aucun lot lu, donnees conservees."; return }
    # Ne jamais remplacer une vente complete par une collecte partielle
    if ($old -and $lots.Count -lt @($old.lots).Count) {
        foreach ($o in $old.lots) { if (-not $lots.ContainsKey($o.n)) { $lots[$o.n] = $o } }
    }
    # Conserver les resultats et photos deja releves si le site les retire
    if ($old) {
        foreach ($o in $old.lots) {
            $l = $lots[$o.n]
            if ($l) {
                if ($null -eq $l.adj -and $null -ne $o.adj) { $l.adj = $o.adj }
                if (@($l.images).Count -eq 0 -and @($o.images).Count -gt 0) { $l.images = @($o.images) }
                if ($null -eq $l.estMin) { $l.estMin = $o.estMin; $l.estMax = $o.estMax }
            }
        }
    }
    $sorted = @($lots.Values | Sort-Object { [int]([regex]::Match($_.n, '\d+').Value) }, { $_.n })
    $past = $date -and ([datetime]$date).Date -lt $today
    Save-Json ([ordered]@{
        code = $code; title = $saleTitle; date = $date; expo = $expo; url = $rootPage.url
        updated = (Get-Date).ToUniversalTime().ToString('s') + 'Z'
        resultsDone = [bool]($past -and @($sorted | Where-Object { $null -ne $_.adj }).Count -gt 0)
        lots = $sorted
    }) $path
    Write-Host "Vente $code : $($sorted.Count) lots enregistres."
}

function Update-Index {
    $list = @(Get-ChildItem -LiteralPath $salesDir -Filter '*.json' | ForEach-Object {
        $s = Read-Json $_.FullName
        [ordered]@{ code = $s.code; title = $s.title; date = "$(if ($s.date) { ([datetime]$s.date).ToString('yyyy-MM-ddTHH:mm') })"; count = @($s.lots).Count; updated = "$($s.updated)" }
    } | Sort-Object { $_.date } -Descending)
    Save-Json ([ordered]@{ updated = (Get-Date).ToUniversalTime().ToString('s') + 'Z'; sales = $list }) (Join-Path $dataDir 'index.json')
}

# ---------------------------------------------------------------- execution
Update-Prices
if (-not $PricesOnly) {
    $Sales = @($Sales | ForEach-Object { $_ -split '[,\s]+' } | ForEach-Object { [regex]::Match($_, '\d{9}').Value } | Where-Object { $_ })
    if ($Sales.Count) {
        foreach ($c in $Sales) { Update-Sale $c $true }
    } else {
        $known = @(Get-ChildItem -LiteralPath $salesDir -Filter '*.json' | ForEach-Object { $_.BaseName })
        $codes = @(@(Find-Sales) + @(Find-References) + $known | Select-Object -Unique)
        Write-Host "Ventes a verifier : $($codes -join ', ')"
        foreach ($c in $codes) {
            try { Update-Sale $c $false } catch { Write-Warning "Vente $c : $($_.Exception.Message)" }
        }
    }
    Update-Index
}
