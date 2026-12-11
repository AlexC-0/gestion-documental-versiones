param([Parameter(Mandatory=$true)][string]$Archive, [Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference = 'Stop'
$toolsRoot = [IO.Path]::GetFullPath((Join-Path (Get-Location) '.local/tools')) + [IO.Path]::DirectorySeparatorChar
$archivePath = [IO.Path]::GetFullPath($Archive)
$destinationPath = [IO.Path]::GetFullPath($Destination)
if (-not $archivePath.StartsWith($toolsRoot, [StringComparison]::OrdinalIgnoreCase) -or -not $destinationPath.StartsWith($toolsRoot, [StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta de herramientas fuera del proyecto.' }
if (Test-Path -LiteralPath $destinationPath) { throw 'El destino ya existe.' }
New-Item -ItemType Directory -Path $destinationPath | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($archivePath)
try {
 foreach ($entry in $zip.Entries) {
  if ($entry.FullName -match '^pgsql/bin/([^/]+)$') {
   $name = $Matches[1]
   if ($name -match '^(pg_dump|pg_restore)\.exe$|\.dll$') {
    $target = [IO.Path]::GetFullPath((Join-Path $destinationPath $name))
    if (-not $target.StartsWith($destinationPath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Entrada de archivo fuera del destino.' }
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $false)
   }
  }
 }
} finally { $zip.Dispose() }
