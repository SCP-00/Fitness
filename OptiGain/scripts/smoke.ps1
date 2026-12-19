$ErrorActionPreference = "Stop"
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:TEMP ("OptiGainQA-" + [Guid]::NewGuid())
$exe = Join-Path $PSScriptRoot "../target/release/optigain.exe"
$process = Start-Process -FilePath $exe -ArgumentList "--smoke" -WindowStyle Hidden -PassThru
if (-not $process.WaitForExit(35000)) { throw "Timed out before the first render" }
if ($process.ExitCode -ne 0) { throw "WebView smoke failed ($($process.ExitCode))" }
Write-Output "PASS WebView2 + Rust planner + desktop UI"
