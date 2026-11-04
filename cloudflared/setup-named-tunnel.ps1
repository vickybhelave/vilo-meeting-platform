<#
.SYNOPSIS
  Vilo Platform - Automated Cloudflare Named Tunnel Setup Assistant
.DESCRIPTION
  Safely guides the setup of a permanent Cloudflare Named Tunnel.
  Checks authentication certificate, avoids overwriting existing configs without backup,
  and prepares the permanent tunnel configuration.
#>

param(
    [string]$Domain = "meet.yourdomain.com",
    [string]$TunnelName = "vilo-production"
)

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "   VILO PERMANENT CLOUDFLARE NAMED TUNNEL SETUP ASSISTANT" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$cfBinary = "C:\Users\vicky\AppData\Local\Temp\node-untun\cloudflared.2026.7.2.exe"
if (-not (Test-Path $cfBinary)) {
    Write-Host "[ERROR] Cloudflared binary not found at $cfBinary" -ForegroundColor Red
    exit 1
}

$cfDir = Join-Path $HOME ".cloudflared"
if (-not (Test-Path $cfDir)) {
    New-Item -ItemType Directory -Path $cfDir -Force | Out-Null
}

$certFile = Join-Path $cfDir "cert.pem"

Write-Host "`n[STEP 1] Checking Cloudflare Account Authentication..." -ForegroundColor Yellow
if (-not (Test-Path $certFile)) {
    Write-Host "[HUMAN ACTION REQUIRED] Cloudflare authentication certificate not found." -ForegroundColor Red
    Write-Host "To authenticate your Cloudflare account:"
    Write-Host "  1. Run: & `"$cfBinary`" login" -ForegroundColor White
    Write-Host "  2. A browser window will open automatically." -ForegroundColor White
    Write-Host "  3. Log into your Cloudflare account and select your website/domain zone." -ForegroundColor White
    Write-Host "  4. Cloudflare will download 'cert.pem' to $certFile." -ForegroundColor White
    Write-Host "  5. Re-run this script after logging in." -ForegroundColor White
    exit 2
} else {
    Write-Host "[PASS] Cloudflare certificate found at $certFile" -ForegroundColor Green
}

Write-Host "`n[STEP 2] Checking for existing tunnel named '$TunnelName'..." -ForegroundColor Yellow
$tunnelsList = & $cfBinary tunnel list 2>&1 | Out-String
if ($tunnelsList -match "$TunnelName\s+([a-f0-9\-]+)") {
    $tunnelId = $matches[1]
    Write-Host "[INFO] Existing tunnel '$TunnelName' found with ID: $tunnelId" -ForegroundColor Green
} else {
    Write-Host "[INFO] Creating new named tunnel '$TunnelName'..." -ForegroundColor White
    $createOutput = & $cfBinary tunnel create $TunnelName 2>&1 | Out-String
    Write-Host $createOutput
    if ($createOutput -match "Created tunnel \S+ with id ([a-f0-9\-]+)") {
        $tunnelId = $matches[1]
    } else {
        Write-Host "[ERROR] Failed to extract tunnel ID from creation output." -ForegroundColor Red
        exit 1
    }
}

Write-Host "`n[STEP 3] Preparing config.yml..." -ForegroundColor Yellow
$configFile = Join-Path $cfDir "config.yml"
if (Test-Path $configFile) {
    $backupConfig = Join-Path $cfDir "config.backup.$(Get-Date -Format 'yyyyMMdd_HHmmss').yml"
    Copy-Item $configFile $backupConfig -Force
    Write-Host "[BACKUP] Existing config backed up to $backupConfig" -ForegroundColor Cyan
}

$configContent = @"
tunnel: $tunnelId
credentials-file: $cfDir\$tunnelId.json

ingress:
  - hostname: $Domain
    service: http://localhost:5000
    originRequest:
      connectTimeout: 30s
      http2Origin: true
  - service: http_status:404
"@

Set-Content -Path $configFile -Value $configContent -Encoding UTF8
Write-Host "[PASS] Tunnel configuration written to $configFile" -ForegroundColor Green

Write-Host "`n[STEP 4] Routing DNS to '$Domain'..." -ForegroundColor Yellow
& $cfBinary tunnel route dns $TunnelName $Domain
Write-Host "[PASS] DNS routing command executed for $Domain" -ForegroundColor Green

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "To start the permanent tunnel:" -ForegroundColor Green
Write-Host "  & `"$cfBinary`" tunnel run $TunnelName" -ForegroundColor White
Write-Host "Or install as Windows Service:" -ForegroundColor Green
Write-Host "  & `"$cfBinary`" service install" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Cyan

