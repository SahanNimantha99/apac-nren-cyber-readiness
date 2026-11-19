param([ValidatePattern('^[a-zA-Z0-9_.-]+$')][string]$Tag = 'release1', [switch]$SkipChecker)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Run-Docker { & docker @args; if ($LASTEXITCODE -ne 0) { throw "Docker failed: $args" } }
Run-Docker buildx build --platform linux/amd64 --target runner --load -t "nren-app:$Tag" .
Run-Docker buildx build --platform linux/amd64 --target ops --load -t "nren-ops:$Tag" .
$Images = @("nren-app:$Tag", "nren-ops:$Tag")
if (-not $SkipChecker) {
  Run-Docker buildx build --platform linux/amd64 --load -t "nren-checker:$Tag" ./services/registry-checker
  $Images += "nren-checker:$Tag"
}
Run-Docker save -o "deploy-images-$Tag.tar" @Images
Write-Host "Created deploy-images-$Tag.tar containing $($Images -join ', ')."
