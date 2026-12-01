<#
.SYNOPSIS
  Envia o projeto do Windows para a VM 03 usando a VM 02 como salto (ProxyJump).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\deploy-remoto.ps1 `
    -Key "$HOME\.ssh\academia.pem" `
    -ProxyHost "ubuntu@18.231.179.174" `
    -AppHost "ubuntu@10.0.8.83"
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Key,
  [string]$ProxyHost = "ubuntu@18.231.179.174",
  [string]$AppHost = "ubuntu@10.0.8.83",
  [string]$Project = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $Key)) {
  throw "Chave SSH nao encontrada: $Key"
}
if (-not (Test-Path (Join-Path $Project "package.json"))) {
  throw "Projeto invalido (package.json nao encontrado): $Project"
}

$bundle = Join-Path $env:TEMP "mt-gym-deploy.tar.gz"
if (Test-Path $bundle) { Remove-Item $bundle -Force }

Write-Host "==> Empacotando $Project"
Push-Location $Project
try {
  tar.exe -czf $bundle `
    --exclude=node_modules `
    --exclude=.git `
    --exclude=.env `
    .
  if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o pacote (tar)." }
} finally {
  Pop-Location
}

$sshOpts = @(
  "-i", $Key,
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=20",
  "-o", "ProxyJump=$ProxyHost"
)

Write-Host "==> Enviando pacote para $AppHost"
& scp.exe @sshOpts $bundle "${AppHost}:/tmp/mt-gym.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "Falha no scp." }

$comando = "rm -rf /tmp/mt-gym && mkdir -p /tmp/mt-gym && " +
           "tar -xzf /tmp/mt-gym.tar.gz -C /tmp/mt-gym && " +
           "sudo bash /tmp/mt-gym/deploy/update.sh /tmp/mt-gym"

Write-Host "==> Executando atualizacao na VM 03"
& ssh.exe @sshOpts $AppHost $comando
if ($LASTEXITCODE -ne 0) { throw "Falha na atualizacao remota." }

Write-Host "==> Concluido. Teste: https://mt-gym.duckdns.org/health"
