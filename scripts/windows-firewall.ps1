# Libera a porta da aplicacao no firewall do Windows.
# Execute em um PowerShell ABERTO COMO ADMINISTRADOR.
#
#   powershell -ExecutionPolicy Bypass -File scripts\windows-firewall.ps1
#
# Sem elevacao o Windows nao cria a regra e o node fica bloqueado na rede.

param(
    [int]$Porta = 3000,
    [string]$Perfil = 'Private'
)

$ErrorActionPreference = 'Stop'

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
    $node = (Get-Process -Name node -ErrorAction SilentlyContinue | Select-Object -First 1).Path
}

if (-not $node) {
    Write-Error "node.exe nao encontrado. Rode 'where node' e informe o caminho."
}

# remove regra antiga com o mesmo nome para nao duplicar
Get-NetFirewallRule -DisplayName "MT GYM Node $Porta" -ErrorAction SilentlyContinue |
    Remove-NetFirewallRule

New-NetFirewallRule `
    -DisplayName "MT GYM Node $Porta" `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $Porta `
    -Program $node `
    -Profile $Perfil `
    -Description "Aplicacao da MT GYM (Node.js) na porta $Porta" | Out-Null

Write-Host "Regra criada: MT GYM Node $Porta ($node, perfil $Perfil)" -ForegroundColor Green
Get-NetFirewallRule -DisplayName "MT GYM Node $Porta" | Select-Object DisplayName, Enabled, Direction, Action
