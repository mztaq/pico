param(
  [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]{2,49}$')][string]$IdentityName,
  [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$Publisher,
  [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$PublisherDisplayName,
  [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+\.0$')][string]$Version
)
$ErrorActionPreference = 'Stop'
foreach ($part in $Version.Split('.')) {
  if ([long]$part -gt 65535) { throw 'Invalid MSIX version component.' }
}
if ($Publisher -notmatch '^CN=') { throw 'Use exact Publisher from Partner Center.' }
$stage = Join-Path $env:RUNNER_TEMP ('pico-msix-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
  $assets = Join-Path $stage 'Assets'
  New-Item -ItemType Directory -Path $assets | Out-Null
  Copy-Item 'src-tauri/target/release/pico-desktop.exe' (Join-Path $stage 'Pico.exe')
  foreach ($file in @('StoreLogo.png','Square44x44Logo.png','Square150x150Logo.png')) {
    Copy-Item (Join-Path 'src-tauri/icons' $file) (Join-Path $assets $file)
  }
  $identity = [System.Security.SecurityElement]::Escape($IdentityName)
  $publisherXml = [System.Security.SecurityElement]::Escape($Publisher)
  $display = [System.Security.SecurityElement]::Escape($PublisherDisplayName)
  $manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="$identity" Publisher="$publisherXml" Version="$Version" ProcessorArchitecture="x64" />
  <Properties><DisplayName>Pico IDE</DisplayName><PublisherDisplayName>$display</PublisherDisplayName><Logo>Assets\StoreLogo.png</Logo></Properties>
  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" /></Dependencies>
  <Resources><Resource Language="en-us" /></Resources>
  <Applications><Application Id="Pico" Executable="Pico.exe" EntryPoint="Windows.FullTrustApplication">
    <uap:VisualElements DisplayName="Pico IDE" Description="Programming and computer science learning" BackgroundColor="transparent" Square150x150Logo="Assets\Square150x150Logo.png" Square44x44Logo="Assets\Square44x44Logo.png" />
  </Application></Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
</Package>
"@
  [System.IO.File]::WriteAllText((Join-Path $stage 'AppxManifest.xml'), $manifest, [System.Text.UTF8Encoding]::new($false))
  $sdkRoot = Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\bin'
  $makeappx = Get-ChildItem -Path $sdkRoot -Filter MakeAppx.exe -Recurse -File |
    Where-Object { $_.Directory.Name -eq 'x64' -and $_.Directory.Parent.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
  if (!$makeappx) { throw 'Windows SDK MakeAppx.exe not found.' }
  New-Item -ItemType Directory -Path 'store-output' -Force | Out-Null
  $package = Join-Path (Resolve-Path 'store-output').Path ('Pico_' + $Version + '_x64.msix')
  & $makeappx.FullName pack /d $stage /p $package /o
  if ($LASTEXITCODE -ne 0 -or !(Test-Path $package)) { throw 'MSIX packaging failed.' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [System.IO.Compression.ZipFile]::OpenRead($package)
  try {
    foreach ($required in @('AppxManifest.xml','AppxBlockMap.xml','Pico.exe','Assets/StoreLogo.png','Assets/Square44x44Logo.png','Assets/Square150x150Logo.png')) {
      if (!($archive.Entries | Where-Object { $_.FullName.Replace('\','/') -eq $required })) { throw "Missing package entry: $required" }
    }
    $entry = $archive.GetEntry('AppxManifest.xml')
    if (!$entry) { throw 'Manifest missing.' }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { [xml]$packedManifest = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $ns = [System.Xml.XmlNamespaceManager]::new($packedManifest.NameTable)
    $ns.AddNamespace('m', 'http://schemas.microsoft.com/appx/manifest/foundation/windows10')
    $ns.AddNamespace('uap', 'http://schemas.microsoft.com/appx/manifest/uap/windows10')
    if ($packedManifest.SelectSingleNode('/m:Package/m:Properties/m:DisplayName', $ns).InnerText -cne 'Pico IDE' -or $packedManifest.SelectSingleNode('/m:Package/m:Applications/m:Application/uap:VisualElements', $ns).GetAttribute('DisplayName') -cne 'Pico IDE') { throw 'Store display name mismatch.' }
  } finally { $archive.Dispose() }
  Get-FileHash -Algorithm SHA256 -LiteralPath $package
  Write-Host 'Unsigned MSIX for Store submission only.'
} finally { Remove-Item -LiteralPath $stage -Recurse -Force }
