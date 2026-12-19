# Windows PowerShell 5.1 or PowerShell 7. Runs locally. Nothing is uploaded.
[CmdletBinding()]
param(
  [string]$Project = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Projects\FreeBody\Training 2.0'),
  [string]$Portable,
  [string]$Destination = ([Environment]::GetFolderPath('MyDocuments'))
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (!$Portable) {
  Add-Type -AssemblyName System.Windows.Forms
  $dialog = New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title = 'Selecciona la copia PORTATIL con contrasena exportada desde OptiGain'
  $dialog.Filter = 'Copia portatil (*.fbb)|*.fbb|Todos los archivos (*.*)|*.*'
  if ($dialog.ShowDialog() -ne 'OK') { throw 'Cancelado. Falta la copia portatil.' }
  $Portable = $dialog.FileName
}
$src = Get-Item -LiteralPath $Portable
if ($src.PSIsContainer -or !$src.Length -or $src.FullName -match '\\(vault|private)\\' -or $src.Extension -match '^\.(json|csv|txt|exe|zip|bin)$') {
  throw 'Selecciona la exportacion portatil cifrada, no el archivo local ni un JSON.'
}
Write-Host ('Archivo seleccionado: '+$src.Name+'  '+$src.LastWriteTime)
if ((Read-Host 'Escribe SI si lo exportaste con contrasena y la guardaste aparte') -cne 'SI') { throw 'Exporta primero la copia protegida.' }
$out = Join-Path $Destination ('OptiGain-Rescate-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $out -ErrorAction Stop | Out-Null
function New-CheckedArchive([string]$Name, [hashtable]$Files) {
  $path = Join-Path $out ($Name+'.partial')
  $hashes = @{}
  $zip = [IO.Compression.ZipFile]::Open($path,[IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($entry in $Files.Keys) {
      $file = $Files[$entry]
      $hashes[$entry] = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file,$entry,[IO.Compression.CompressionLevel]::Fastest)
    }
  } finally { $zip.Dispose() }
  $zip = [IO.Compression.ZipFile]::OpenRead($path)
  try {
    if ($zip.Entries.Count -ne $Files.Count) { throw 'Numero de archivos incorrecto' }
    foreach ($entry in $zip.Entries) {
      $stream = $entry.Open()
      try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
      finally { $stream.Dispose() }
      if ($hash -ne $hashes[$entry.FullName]) { throw ('Error de verificacion: '+$entry.FullName) }
    }
  } finally { $zip.Dispose() }
  $final = Join-Path $out ($Name+'.zip')
  [IO.File]::Move($path,$final)
  Write-Host ('ZIP verificado: '+$final)
  Write-Host ('SHA256: '+(Get-FileHash -LiteralPath $final).Hash)
}
$personal = @{}
$personal['OptiGain'+$src.Extension] = $src.FullName
New-CheckedArchive 'OptiGain-Personal' $personal
Write-Host 'Solo el ZIP Personal es para tu chat privado. El ZIP no agrega cifrado. Conserva la clave de la exportacion.'
$root = (Get-Item -LiteralPath $Project).FullName
if (!(Test-Path -LiteralPath (Join-Path $root 'OptiGain.exe')) -or !(Test-Path -LiteralPath (Join-Path $root 'engine\src\lib.rs'))) { throw 'No se encontro el proyecto completo. El ZIP Personal ya esta guardado.' }
if ($out.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) {throw 'Elige un destino fuera del proyecto.'}
$files=@{}
function Add-ProjectFolder([string]$Dir) {
  foreach ($item in Get-ChildItem -LiteralPath $Dir -Force) {
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
    if ($item.PSIsContainer) {
      if ($item.Name -notin @('.git','.gradle','.idea','.cxx','node_modules','target','private','vault','build','dist','qa','__pycache__')) { Add-ProjectFolder $item.FullName }
    } elseif ($item.Name -notmatch '^(\.env|local\.properties$|key\.properties$)|\.(fbb|pfx|key|pem|keystore|jks|db|sqlite|log|lnk)$') {
      $files[$item.FullName.Substring($root.Length+1).Replace('\','/')] = $item.FullName
    }
  }
}
Add-ProjectFolder $root
foreach ($shot in 'start075','focus075','month','gain075','signals076','grip076') {
  $png = Join-Path $root ('qa\'+$shot+'.png')
  if (Test-Path -LiteralPath $png) { $files['qa/'+$shot+'.png']=$png }
}
New-CheckedArchive 'OptiGain-Proyecto-PRIVADO' $files
$assets=@($files.Keys | Where-Object { $_ -match '\.(blend|fbx|glb|gltf|obj|usd|usdz|vrm|dae|zip)$' } | Sort-Object)
$assets | Set-Content -LiteralPath (Join-Path $out 'Inventario-3D.txt') -Encoding UTF8
Write-Host 'Revisa Inventario-3D.txt. Copia por separado los originales y texturas externos al proyecto.'
Write-Host 'Guarda los ZIP fuera del PC y prueba restaurar la exportacion antes de formatear. No publiques el ZIP privado.'
