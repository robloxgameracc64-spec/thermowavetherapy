# Starts the local Quasar server and exposes it through the ngrok static domain
# the Google Sites embed points at (sites-embed.html TUNNEL / embed.json url).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$tunnelHost = "splice-arrogance-spider.ngrok-free.dev"

$server = Start-Process node -ArgumentList "tools/serve.mjs", "site", "5178" -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 800
Write-Host ""
Write-Host "  Quasar server: http://localhost:5178"
Write-Host "  ngrok tunnel:  https://$tunnelHost"
Write-Host "  Close this window to stop both."
Write-Host ""
try { ngrok http "--url=$tunnelHost" 5178 } finally { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
