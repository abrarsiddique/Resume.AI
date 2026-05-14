$content = Get-Content -Path "index_new.html" -Raw

# Extract CSS
$cssMatch = [regex]::Match($content, '(?s)<style>(.*?)</style>')
if ($cssMatch.Success) {
    Set-Content -Path "css\main.css" -Value $cssMatch.Groups[1].Value.Trim()
}

# Extract JS
$jsMatch = [regex]::Match($content, '(?s)<script>(.*?)</script>')
if ($jsMatch.Success) {
    Set-Content -Path "js\main.js" -Value $jsMatch.Groups[1].Value.Trim()
}

# Replace inline with links
$newHtml = $content -replace '(?s)<style>.*?</style>', '<link rel="stylesheet" href="css/main.css">
    <link rel="stylesheet" href="css/features.css">'
$newHtml = $newHtml -replace '(?s)<script>.*?</script>', '<script src="js/main.js"></script>
    <script src="js/features.js"></script>'

Set-Content -Path "index_new.html" -Value $newHtml
Write-Host "Extraction complete"
