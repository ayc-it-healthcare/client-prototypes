<# ============================================================
   Packages the client prototypes.

     powershell -ExecutionPolicy Bypass -File build.ps1
     powershell -ExecutionPolicy Bypass -File build.ps1 -SkipMeridianExport
     powershell -ExecutionPolicy Bypass -File build.ps1 -SkipCapture

   Steps
     1. Builds the Meridian web export (..\..\meridian-app) and copies
        it to .\meridian\
     2. Runs capture.mjs: screenshots, mockup PDFs, wireframe PDFs
     3. Writes the zips into .\dist\

   Output in .\dist\
     aycit-prototypes-YYYYMMDD.zip      extract into <aycit.org document root>/prototypes/
     dental-practice-prototype.zip  the website prototype, opens from disk
     pharmacy-app-app-prototype.zip   the app prototype, opens from disk
     meridian-web-preview.zip           needs a web server at /prototypes/meridian/
     meridian-app-source.zip            the Expo project without node_modules

   The hosted zip carries a .htaccess that keeps the folder out of
   search engines. It has no RewriteEngine line on purpose, so the
   root .htaccess HTTPS redirect still applies inside /prototypes/.

   Entries are written with forward slashes. Compress-Archive in
   Windows PowerShell 5.1 writes backslashes, which cPanel's
   extractor turns into file names like "site\style.css".
   ============================================================ #>
param([switch]$SkipMeridianExport, [switch]$SkipCapture)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$here     = $PSScriptRoot
$meridian = Join-Path (Split-Path (Split-Path $here -Parent) -Parent) 'meridian-app'
$dist     = Join-Path $here 'dist'
$stamp    = Get-Date -Format 'yyyyMMdd'
$utf8     = New-Object System.Text.UTF8Encoding($false)

# ---- 1. Meridian web export -> .\meridian ------------------------
if (-not $SkipMeridianExport) {
  Write-Host 'Building the Meridian web export...'
  Push-Location $meridian
  try {
    # npx writes progress to stderr, which PowerShell 5.1 would treat as a failure
    $ErrorActionPreference = 'Continue'
    & npx expo export --platform web 2>&1 | Out-Null
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0) { throw "expo export failed with exit code $code" }
  } finally { Pop-Location }
}
$webDist = Join-Path $meridian 'dist'
if (-not (Test-Path (Join-Path $webDist 'index.html'))) { throw "No Meridian web export at $webDist. Run without -SkipMeridianExport." }

$target = Join-Path $here 'meridian'
if (Test-Path $target) { Remove-Item $target -Recurse -Force }
Copy-Item $webDist $target -Recurse
# routes that only exist for development, and the duplicate group-path copies
Remove-Item (Join-Path $target '(tabs)') -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $target '_sitemap.html') -Force -ErrorAction SilentlyContinue
# The export writes home.html, refills.html and so on. Shared hosting will not
# serve /home without a rewrite rule, so give each route a folder copy as well:
# /prototypes/meridian/home/ then works on a page reload.
Get-ChildItem $target -Filter '*.html' -File | Where-Object { $_.Name -notin 'index.html', '+not-found.html' } | ForEach-Object {
  $dir = Join-Path $target $_.BaseName
  New-Item -ItemType Directory -Force $dir | Out-Null
  Copy-Item $_.FullName (Join-Path $dir 'index.html')
}
Write-Host 'Copied the Meridian web export to .\meridian'

# ---- 2. screenshots and PDFs ---------------------------------------
if (-not $SkipCapture) {
  Write-Host 'Capturing screenshots and printing PDFs...'
  & node (Join-Path $here 'capture.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'capture.mjs reported problems. Fix them before packaging.' }
}

# ---- 3. zips ----------------------------------------------------------
New-Item -ItemType Directory -Force $dist | Out-Null

function New-Zip($zipPath, [scriptblock]$fill) {
  if (Test-Path $zipPath) { Remove-Item $zipPath }
  $fs = [IO.File]::Open($zipPath, [IO.FileMode]::CreateNew)
  $archive = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
  try { & $fill $archive } finally { $archive.Dispose(); $fs.Dispose() }
  $size = [math]::Round((Get-Item $zipPath).Length / 1KB)
  Write-Host ("  {0}  ({1} KB)" -f (Split-Path $zipPath -Leaf), $size)
}
function Add-Text($archive, $name, $text) {
  $w = New-Object IO.StreamWriter($archive.CreateEntry($name).Open(), $utf8)
  $w.Write($text.Replace("`r`n", "`n"))
  $w.Dispose()
}
# Adds every file under $dir as $prefix/<relative path>, skipping what -Exclude matches.
function Add-Tree($archive, $dir, $prefix, [string[]]$Exclude = @()) {
  $root = (Resolve-Path $dir).Path.TrimEnd('\')
  Get-ChildItem $root -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
    foreach ($pattern in $Exclude) { if ($rel -match $pattern) { return } }
    $entry = if ($prefix) { "$prefix/$rel" } else { $rel }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $entry) | Out-Null
  }
}

$htaccess = @'
# aycit.org/prototypes - client prototypes, kept out of search engines.
# The root .htaccess still applies here (HTTPS redirect, caching,
# security headers). Do not add RewriteEngine to this file: it would
# stop the root's HTTPS rule from applying inside this folder.

Options -Indexes
DirectoryIndex index.html

<IfModule mod_headers.c>
  Header set X-Robots-Tag "noindex, nofollow"
</IfModule>
'@

Write-Host 'Writing zips to .\dist'

# hosted copy: everything a browser needs, nothing else
New-Zip (Join-Path $dist "aycit-prototypes-$stamp.zip") {
  param($a)
  Add-Text $a '.htaccess' $htaccess
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($a, (Join-Path $here 'index.html'), 'index.html') | Out-Null
  Add-Tree $a (Join-Path $here 'shared') 'shared'
  Add-Tree $a (Join-Path $here 'dental-practice') 'dental-practice' -Exclude '^export/'
  Add-Tree $a (Join-Path $here 'pharmacy-app') 'pharmacy-app' -Exclude '^export/'
  Add-Tree $a (Join-Path $here 'meridian') 'meridian'
}

# per-client copies for the Drive folders
New-Zip (Join-Path $dist 'dental-practice-prototype.zip') {
  param($a)
  Add-Text $a 'READ ME FIRST.txt' "Sample Street Dental - website prototype`n`nExtract this whole folder first (right-click the zip, Extract All), then open site/index.html in a browser.`nOpening index.html from inside the zip loads the page without its styling.`n`nSample content only. Nothing is sent or stored.`nPrepared by AYC IT Healthcare."
  Add-Tree $a (Join-Path $here 'dental-practice\site') 'site'
}
New-Zip (Join-Path $dist 'pharmacy-app-app-prototype.zip') {
  param($a)
  Add-Text $a 'READ ME FIRST.txt' "Sample Compounding Pharmacy - app prototype`n`nExtract this whole folder first (right-click the zip, Extract All), then open app/index.html in a browser.`nOpening index.html from inside the zip loads the page without its styling.`n`nSample data only. Patient, prescriber and prescription details are fictional. Nothing is sent or stored.`nPrepared by AYC IT Healthcare."
  Add-Tree $a (Join-Path $here 'pharmacy-app\app') 'app'
}
New-Zip (Join-Path $dist 'meridian-web-preview.zip') {
  param($a)
  Add-Text $a 'READ ME FIRST.txt' "Meridian - web preview of the iOS and Android app`n`nThis build expects to be served from /prototypes/meridian/ on a web server, so it does not open from disk.`nThe hosted copy is at https://aycit.org/prototypes/meridian/ once aycit-prototypes-$stamp.zip has been uploaded.`nTo run the app itself, use the source zip and follow its README.`n`nSample data only. Prepared by AYC IT Healthcare."
  Add-Tree $a (Join-Path $here 'meridian') 'meridian'
}
New-Zip (Join-Path $dist 'meridian-app-source.zip') {
  param($a)
  Add-Tree $a $meridian 'meridian-app' -Exclude '^node_modules/', '^dist/', '^\.expo/', '^\.git/', '^expo-env\.d\.ts$'
}

Write-Host ''
Write-Host "Upload dist\aycit-prototypes-$stamp.zip into <aycit.org document root>/prototypes/ in cPanel File Manager, then Extract."
