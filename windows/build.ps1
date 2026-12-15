# Build a single x64 executable from the generated offline HTML.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path -Parent $here
$inputFile = Join-Path $root 'dist\app.html'
$out = Join-Path $root 'dist\FleetManeuver.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw 'The .NET Framework x64 C# compiler is missing.'
}
if (!(Test-Path -LiteralPath $inputFile -PathType Leaf)) {
    throw 'Build the offline page dist/app.html first.'
}

# Cache dependencies outside the source and distribution directories.
$version = '1.0.4191.47'
$sha256 = 'F492BBF547D0DA329553B6727435B677579B1E9F91CC9E4A1AD029366D5F23D0'
$cache = Join-Path $root ".cache\webview2-$version"
[IO.Directory]::CreateDirectory($cache) | Out-Null
$pkg = Join-Path $cache 'webview2.nupkg'
if (!(Test-Path -LiteralPath $pkg -PathType Leaf)) {
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    $temp = Join-Path $cache ([Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        Invoke-WebRequest -Uri $url -OutFile $temp -UseBasicParsing
        if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $sha256) {
            throw 'Unexpected WebView2 SDK digest.'
        }
        [IO.File]::Move($temp, $pkg)
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
    }
}
if ((Get-FileHash -LiteralPath $pkg -Algorithm SHA256).Hash -ne $sha256) {
    throw "Unexpected cached WebView2 SDK digest. Check $pkg."
}

$files = @(
    'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
    'lib/net462/Microsoft.Web.WebView2.Core.dll',
    'build/native/x64/WebView2Loader.dll',
    'LICENSE.txt',
    'NOTICE.txt'
)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($pkg)
try {
    foreach ($key in $files) {
        $entry = $zip.GetEntry($key)
        if ($null -eq $entry) { throw "Missing WebView2 archive entry $key" }
        $target = Join-Path $cache $entry.Name
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
    }
} finally {
    $zip.Dispose()
}

$opts = @(
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
    "/out:$out", "/win32icon:$here\wheel.ico", "/win32manifest:$here\windows.manifest",
    '/r:System.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll',
    "/r:$cache\Microsoft.Web.WebView2.Core.dll", "/r:$cache\Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$inputFile,app.html"
)
foreach ($key in $files) {
    $file = [IO.Path]::GetFileName($key)
    $opts += "/resource:$cache\$file,$file"
}
$opts += "$here\Assistant.cs"
& $compiler @opts
if ($LASTEXITCODE -ne 0) { throw "Compilation failed with exit code $LASTEXITCODE." }
Get-Item -LiteralPath $out | Select-Object FullName, Length, LastWriteTime
