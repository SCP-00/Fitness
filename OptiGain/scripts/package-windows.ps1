param([string]$CertificateThumbprint,[switch]$PublicRelease)
$ErrorActionPreference="Stop"
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
 if ($PublicRelease -and !$CertificateThumbprint){throw "A public build requires an existing trusted code signing certificate"}
 $runner = if(Get-Command node -ErrorAction SilentlyContinue){"node"} elseif(Get-Command bun -ErrorAction SilentlyContinue){"bun"} else {throw "Node.js o Bun es necesario para verificar el paquete"}
 & $runner scripts/check-package.mjs
 if($LASTEXITCODE){throw "Unexpected release resources"}
 $compiler=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
 $root=(Get-Location).Path
 $app=Join-Path $root 'qa\OptiGain-Payload.exe'
 $setup=Join-Path $root 'OptiGainSetup.exe'
 $digest=Join-Path $root 'qa\Payload.cs'
 Copy-Item -LiteralPath 'target/release/optigain.exe' -Destination $app -Force
 function Set-OptiGainSignature([string]$Target){
   if(!$CertificateThumbprint){return}
   $certificate=Get-ChildItem Cert:\CurrentUser\My,Cert:\LocalMachine\My -CodeSigningCert | Where-Object { $_.Thumbprint -eq $CertificateThumbprint -and $_.HasPrivateKey } | Select-Object -First 1
   if(!$certificate){throw "Certificate unavailable"}
   $result=Set-AuthenticodeSignature -FilePath $Target -Certificate $certificate -HashAlgorithm SHA256
   if($result.Status -ne 'Valid'){throw "Invalid signature"}
 }
 Set-OptiGainSignature $app
 $hash=(Get-FileHash -LiteralPath $app).Hash
 [IO.File]::WriteAllText($digest,('static class Payload { public const string Digest="'+$hash+'"; }'))
 & $compiler /nologo /optimize+ /win32icon:native/icons/icon.ico /target:winexe /platform:x64 /reference:Microsoft.CSharp.dll "/out:$setup" "/resource:$app,payload" scripts\Setup.cs $digest
 if($LASTEXITCODE){throw "Compilation failed"}
 Set-OptiGainSignature $setup
 $test=Start-Process -FilePath $setup -WindowStyle Hidden -ArgumentList '--test' -PassThru -Wait
 if($test.ExitCode){throw "Setup test failed $($test.ExitCode)"}
 Write-Output "PASS isolated install, legacy upgrade, managed shortcuts, rollback, redo, uninstall"
 Get-FileHash -LiteralPath $setup | Format-List Hash
} finally {Pop-Location}
