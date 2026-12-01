# Runbook de implantação na AWS

Projeto: **MT GYM** — Node.js + Express + EJS + **MySQL 8** + Nginx.
Três VMs Ubuntu Server 24.04 LTS na mesma VPC. **Sem containers.**

Este documento descreve a infraestrutura **real** do projeto, na ordem em que foi montada.

| Marcador | Valor no projeto |
|---|---|
| Domínio | `mt-gym.duckdns.org` (DuckDNS, sem Elastic IP) |
| IP público da VM 02 | `18.231.79.174` (dinâmico) |
| VPC | `10.0.0.0/20` |
| Chave SSH | `CHAVE.pem` |

---

## Arquitetura

```text
Internet
   │  HTTPS 443 (única porta pública)
   ▼
VM 02 — Nginx + TLS (Let's Encrypt DNS-01)
  pública 18.231.79.174 │ privada 10.0.0.162
   │  HTTP 3000 (rede privada)
   ▼
VM 03 — Node.js 20 + Express + EJS
  privada 10.0.8.83:3000 │ systemd "academia"
   │  MySQL 3306 (rede privada)
   ▼
VM 01 — MySQL 8
  privada 10.0.8.50 │ banco "academia"
```

| VM | Papel | IP privado | IP público | Security Group |
|---|---|---|---|---|
| VM 01 | MySQL 8 | `10.0.8.50` | — | `sg-academia-db` |
| VM 02 | Nginx + TLS | `10.0.0.162` | `18.231.79.174` (dinâmico) | `sg-academia-proxy` |
| VM 03 | Aplicação :3000 | `10.0.8.83` | — | `sg-academia-app` |

---

## PASSO 1 — VPC e rede

1. VPC `academia-vpc` com CIDR **`10.0.0.0/20`** e DNS habilitado.
2. Sub-redes:
   - `academia-publica` — `10.0.0.0/24` (VM 02)
   - `academia-privada-a` — `10.0.8.0/24` (VM 01)
   - `academia-privada-b` — `10.0.8.0/24` (VM 03)

   > Se as duas sub-redes privadas usarem o mesmo CIDR, crie-as em zonas de disponibilidade diferentes.
3. Internet Gateway `academia-igw` anexado à VPC.
4. Route table pública: `0.0.0.0/0 → igw`. Route table privada: apenas a rota `local`
   (as VMs privadas não precisam de NAT para o escopo do projeto; para instalar
   pacotes use SSM ou um NAT Gateway temporário).
5. **Sem Elastic IP.** A VM 02 recebe IP público automático e o DuckDNS acompanha
   a mudança por um timer systemd.

---

## PASSO 2 — Security Groups

Regras mínimas (encadeadas por SG, não por CIDR amplo):

| SG | Porta | Origem |
|---|---|---|
| `sg-academia-proxy` | 443 | `0.0.0.0/0` |
| `sg-academia-proxy` | 22 | IP do operador `/32` |
| `sg-academia-app` | 3000 | `sg-academia-proxy` |
| `sg-academia-app` | 22 | `sg-academia-proxy` |
| `sg-academia-db` | 3306 | `sg-academia-app` |
| `sg-academia-db` | 22 | `sg-academia-proxy` |

> **Armadilha já registrada:** uma regra criada como `0.0.0.0/24` em vez de
> `0.0.0.0/0` (ou `10.0.0.0/20`) derruba a comunicação. Verifique o CIDR duas vezes.
> A porta **80 não é aberta** em nenhum SG.

---

## PASSO 3 — Instâncias

AMI **Ubuntu Server 24.04 LTS (HVM)**, `t3.micro`, mesma key pair.

| VM | Subnet | IP privado | SG |
|---|---|---|---|
| 01 | `academia-privada-a` | `10.0.8.50` | `sg-academia-db` |
| 02 | `academia-publica` | `10.0.0.162` | `sg-academia-proxy` |
| 03 | `academia-privada-b` | `10.0.8.83` | `sg-academia-app` |

O IP privado é definido em **Configure Network Interfaces → Primary private IPv4**.

---

## PASSO 4 — SSH e transferência

```powershell
icacls CHAVE.pem /inheritance:r
icacls CHAVE.pem /grant:r "$($env:USERNAME):(R)"

# a VM 02 é o único ponto de entrada
ssh -i CHAVE.pem ubuntu@mt-gym.duckdns.org

# salto para as VMs privadas
ssh -i CHAVE.pem -J ubuntu@mt-gym.duckdns.org ubuntu@10.0.8.83
ssh -i CHAVE.pem -J ubuntu@mt-gym.duckdns.org ubuntu@10.0.8.50

# envio do projeto para a VM 03
scp -i CHAVE.pem -o ProxyJump=ubuntu@mt-gym.duckdns.org -r .\ ubuntu@10.0.8.83:/tmp/academia
```

Nas três VMs:

```bash
sudo nano /etc/ssh/sshd_config.d/99-academia.conf
# PasswordAuthentication no
# PermitRootLogin no
sudo systemctl restart ssh
```

O UFW deve permitir apenas o necessário:

```bash
# VM 02
sudo ufw allow 22/tcp
sudo ufw allow 443/tcp

# VM 03
sudo ufw allow from 10.0.0.0/20 to any port 3000 proto tcp
sudo ufw allow from 10.0.0.0/20 to any port 22 proto tcp

# VM 01
sudo ufw allow from 10.0.0.0/20 to any port 3306 proto tcp
sudo ufw allow from 10.0.0.0/20 to any port 22 proto tcp

sudo ufw enable
sudo ufw status verbose
```

---

## PASSO 5 — VM 01: MySQL

```bash
sudo apt update
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
mysql --version
```

```bash
sudo mysql
```

```sql
CREATE DATABASE academia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'gym_user'@'10.0.8.%' IDENTIFIED BY '<SENHA_DB>';
GRANT ALL PRIVILEGES ON academia.* TO 'gym_user'@'10.0.8.%';
FLUSH PRIVILEGES;
```

Habilite escuta na rede privada:

```bash
sudo nano /etc/mysql/mysql.conf.d/mysqld.cnf
# bind-address = 0.0.0.0
sudo systemctl restart mysql
```

Carregue o schema e os dados de demonstração:

```bash
mysql -u root -p academia < /tmp/schema.sql
```

> MySQL 8 usa `caching_sha2_password`. A aplicação já conecta com
> `allowPublicKeyRetrieval: true` em `src/db.js` — sem isso o `/health` retorna
> `db: erro`.

---

## PASSO 6 — VM 03: aplicação

```bash
sudo apt update
sudo apt install -y nodejs npm rsync
node -v    # >= 20

sudo useradd --system --create-home --shell /usr/sbin/nologin academia
sudo mkdir -p /opt/academia
sudo chown -R academia:academia /opt/academia

sudo -u academia cp -r /tmp/academia/. /opt/academia/
cd /opt/academia
sudo -u academia npm ci --omit=dev
```

Crie o `.env` a partir do `.env.example` (nunca versione o `.env`):

```bash
sudo -u academia cp .env.example .env
sudo -u academia nano .env
# DB_HOST=10.0.8.50
# DB_USER=gym_user
# DB_PASSWORD=<SENHA_DB>
# SESSION_SECRET=<string longa e aleatoria>
# SESSION_STORE=   (vazio em producao -> usa MySQL)
sudo chmod 600 .env
sudo chown academia:academia .env
```

Instale o serviço:

```bash
sudo cp deploy/academia.service /etc/systemd/system/academia.service
sudo systemctl daemon-reload
sudo systemctl enable --now academia
sudo systemctl status academia --no-pager
curl -s http://127.0.0.1:3000/health
```

Saída esperada: `{"status":"ok","db":"ok"}`.

Pasta de uploads (fotos do mural):

```bash
sudo mkdir -p /opt/academia/public/uploads/seed
sudo chown -R academia:academia /opt/academia/public/uploads
sudo chmod -R u+rwX /opt/academia/public/uploads
```

---

## PASSO 7 — VM 02: Nginx e TLS

```bash
sudo apt update
sudo apt install -y nginx
sudo cp /tmp/nginx-academia.conf /etc/nginx/sites-available/academia
sudo ln -sf /etc/nginx/sites-available/academia /etc/nginx/sites-enabled/academia
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

O site escuta **apenas na 443** e faz `proxy_pass http://10.0.8.83:3000`.
A configuração já inclui `client_max_body_size 10m`, HSTS e cabeçalhos de segurança.

### DuckDNS

```bash
mkdir -p ~/duckdns
echo "dns_duckdns_token=<TOKEN>" > ~/duckdns/duckdns.ini
chmod 600 ~/duckdns/duckdns.ini
```

Timer de atualização do IP público:

```bash
sudo tee /usr/local/bin/duckdns-update.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
TOKEN="$(sed -n 's/^dns_duckdns_token=//p' /home/ubuntu/duckdns/duckdns.ini)"
curl -fsS "https://www.duckdns.org/update?domains=mt-gym&token=${TOKEN}&ip=" >/dev/null
EOF
sudo chmod 700 /usr/local/bin/duckdns-update.sh
```

```ini
# /etc/systemd/system/duckdns-update.service
[Unit]
Description=Atualiza o IP no DuckDNS
[Service]
Type=oneshot
ExecStart=/usr/local/bin/duckdns-update.sh
```

```ini
# /etc/systemd/system/duckdns-update.timer
[Unit]
Description=Atualiza o DuckDNS a cada 5 minutos
[Timer]
OnBootSec=1min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
```

```bash
sudo systemctl enable --now duckdns-update.timer
nslookup mt-gym.duckdns.org 8.8.8.8
```

### Certificado (DNS-01, sem abrir a porta 80)

```bash
sudo apt install -y certbot python3-certbot-dns-duckdns
sudo certbot certonly \
  --authenticator dns-duckdns \
  --dns-duckdns-credentials ~/duckdns/duckdns.ini \
  --dns-duckdns-propagation-seconds 60 \
  -d mt-gym.duckdns.org
sudo certbot renew --dry-run
```

---

## PASSO 8 — Validação

```bash
# VM 03
curl -s http://127.0.0.1:3000/health

# VM 02
sudo nginx -t
curl -k -s https://localhost/health

# Windows
curl.exe -sI https://mt-gym.duckdns.org
curl.exe -s  https://mt-gym.duckdns.org/health
```

Esperado: `HTTP/2 200` e `{"status":"ok","db":"ok"}`.

Checklist final:

- [ ] `https://mt-gym.duckdns.org` abre com cadeado válido
- [ ] porta 80 recusa conexão (`curl -s http://mt-gym.duckdns.org` falha)
- [ ] login do aluno funciona
- [ ] mural permite publicar foto e comentar
- [ ] ficha de treino abre e imprime
- [ ] `/admin/treinos` gera plano para um aluno
- [ ] `/health` retorna banco `ok`

---

## Atualização do código (dia a dia)

Na VM 03:

```bash
sudo bash deploy/update.sh /caminho/do/projeto
```

Do Windows, com ProxyJump:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy-remoto.ps1 `
  -Key "$HOME\Downloads\Matheus\Vm-03-app.pem" `
  -ProxyKey "$HOME\Downloads\Matheus\Vm-02-proxy.pem" `
  -ProxyHost "ubuntu@mt-gym.duckdns.org" `
  -AppHost "ubuntu@10.0.8.83"
```

> `-ProxyKey` autentica na VM 02 e `-Key` na VM 03; se as duas usarem a mesma
> chave, basta `-Key`. O script preserva `.env` e `public/uploads`, instala
> dependências, aplica a migração (`node scripts/migrar.js`) e reinicia o serviço.

---

## Problemas conhecidos

| Sintoma | Causa provável | Correção |
|---|---|---|
| SSH recusado | UFW da VM sem 22/tcp | `sudo ufw allow 22/tcp` |
| Site não abre | UFW/SG sem 443 | liberar 443 na VM 02 |
| `502 Bad Gateway` | app parada ou `proxy_pass` errado | `systemctl status academia` |
| `504 Gateway Timeout` | SG da VM 03 sem 3000 para o SG da proxy | ajustar origem da regra |
| `db: erro` | senha, SG 3306 ou `caching_sha2_password` | conferir `.env` e `allowPublicKeyRetrieval` |
| Upload falha | permissão em `public/uploads` ou arquivo > 6 MB | `chown academia:academia` |
| Tabela inexistente no mural | migração social não aplicada | `node scripts/migrar.js` |
