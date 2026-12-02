$ErrorActionPreference = 'Stop'

if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    Write-Host 'Created .env from .env.example.' -ForegroundColor Green
}

$secret = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
$envText = Get-Content '.env' -Raw
if ($envText -match '(?m)^JWT_SECRET=replace-with-a-long-random-secret-at-least-32-characters\s*$') {
    $envText = [regex]::Replace($envText, '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$secret")
    Set-Content '.env' $envText -NoNewline
    Write-Host 'Generated a private JWT_SECRET in .env.' -ForegroundColor Green
}

Write-Host ''
Write-Host 'IMPORTANT: Edit .env and set STAFF_SEED_EMAIL and STAFF_SEED_PASSWORD if you need a Staff account.' -ForegroundColor Yellow
Write-Host 'Install dependencies with: npm install' -ForegroundColor Cyan
Write-Host 'Start the API with: npm run start:dev' -ForegroundColor Cyan
