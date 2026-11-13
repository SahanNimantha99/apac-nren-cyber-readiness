# Run from the existing working project while its local database is running.
# Write the binary dump inside the container, then copy: Windows redirection can corrupt binaries.
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force data/private | Out-Null
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl -f /tmp/nren-transfer.dump'
if ($LASTEXITCODE -ne 0) { throw 'Database export failed' }
docker compose cp db:/tmp/nren-transfer.dump data/private/database.dump
if ($LASTEXITCODE -ne 0) { throw 'Database copy failed' }
docker compose exec -T db rm /tmp/nren-transfer.dump
if (Test-Path storage) { tar -czf data/private/storage.tar.gz -C storage .; if ($LASTEXITCODE -ne 0) { throw 'Storage export failed' } }
if (docker compose ps -q --status running registry-checker) {
    docker compose exec -T registry-checker tar -czf /tmp/checker-transfer.tar.gz -C /data .
    if ($LASTEXITCODE -ne 0) { throw 'Checker archive failed' }
    docker compose cp registry-checker:/tmp/checker-transfer.tar.gz data/private/checker.tar.gz
    if ($LASTEXITCODE -ne 0) { throw 'Checker archive copy failed' }
    docker compose exec -T registry-checker rm /tmp/checker-transfer.tar.gz
}
Write-Host 'Database exported. Copy data/private, the original encryption/session/checker keys, and storage as described in docs/DEPLOY.md.'
