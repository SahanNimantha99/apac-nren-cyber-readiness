param([ValidatePattern('^[a-zA-Z0-9_.-]+$')][string]$Tag = 'release1')
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Run-Docker { & docker @args; if ($LASTEXITCODE -ne 0) { throw "Docker failed: $args" } }
Run-Docker buildx build --platform linux/amd64 --target runner --load -t "nren-app:$Tag" .
Run-Docker buildx build --platform linux/amd64 --target ops --load -t "nren-ops:$Tag" .
Run-Docker buildx build --platform linux/amd64 --load -t "nren-checker:$Tag" ./services/registry-checker
Run-Docker save -o "deploy-images-$Tag.tar" "nren-app:$Tag" "nren-ops:$Tag" "nren-checker:$Tag"
Write-Host "Created deploy-images-$Tag.tar. Keep all three image tags together."
