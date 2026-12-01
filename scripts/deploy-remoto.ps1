<#
.SYNOPSIS
  Envia o projeto do Windows para a VM 03 usando a VM 02 como salto (ProxyJump).

.DESCRIPTION
  As VMs podem usar pares de chaves diferentes: -ProxyKey autentica na VM 02
  (entrada pública) e -Key autentica na VM 03. Se -ProxyKey for omitido, a
  mesma chave de -Key é usada nos dois saltos.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\deploy-remoto.ps1 `
    -Key "$HOME\Downloads\Matheus\Vm-03-app.pem" `
    -ProxyKey "$HOME\Downloads\Matheus\Vm-02-proxy.pem" `
    -ProxyHost "ubuntu@mt-gym.duckdns.org" `
    -AppHost "ubuntu@10.0.8.83"
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Key,
  [string]$ProxyKey,
  [string]$ProxyHost = "ubuntu@mt-gym.duckdns.org",
  [string]$AppHost = "ubuntu@10.0.8.83",
  [string]$Project = ""
)

$ErrorActionPreference = "Stop"

if (-not $Project) {
  $Project = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
}
if (-not $ProxyKey) { $ProxyKey = $Key }

if (-not (Test-Path $Key)) {
  throw "Chave SSH da aplicacao nao encontrada: $Key"
}
if (-not (Test-Path $ProxyKey)) {
  throw "Chave SSH da proxy nao encontrada: $ProxyKey"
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

$proxyCommand = "ssh -i `"$ProxyKey`" -o StrictHostKeyChecking=accept-new -W %h:%p $ProxyHost"
$sshCommon = @(
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=20",
  "-o", "ProxyCommand=$proxyCommand"
)

Write-Host "==> Enviando pacote para $AppHost"
& scp.exe -i $Key @sshCommon $bundle "${AppHost}:/tmp/mt-gym.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "Falha no scp." }

$comando = "rm -rf /tmp/mt-gym && mkdir -p /tmp/mt-gym && " +
           "tar -xzf /tmp/mt-gym.tar.gz -C /tmp/mt-gym && " +
           "sudo bash /tmp/mt-gym/deploy/update.sh /tmp/mt-gym"

Write-Host "==> Executando atualizacao na VM 03"
& ssh.exe -i $Key @sshCommon $AppHost $comando
if ($LASTEXITCODE -ne 0) { throw "Falha na atualizacao remota." }

Write-Host "==> Concluido. Teste: https://mt-gym.duckdns.org/health"
