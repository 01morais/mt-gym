# Instalação completa — o que vai em cada VM (AWS / Ubuntu 24.04)

Comando executado na sua máquina Windows está marcado com `PS>`.
Comando executado dentro de uma VM está marcado com `$`.
Substitua `<SENHA_DB>`, `SECRET_FORTE`, `SEU_DOMINIO`, `CHAVE.pem`, `18.231.179.174` e `MEU_IP`.

Topologia:

| VM  | Função        | IP privado | Porta servida | Pacotes principais                     |
|-----|---------------|------------|---------------|----------------------------------------|
| 01  | MySQL         | 10.0.8.50  | 3306          | mysql-server, mysql-client             |
| 02  | Proxy reverso | 18.231.179.174  | 443           | nginx, certbot                         |
| 03  | Aplicação     | 10.0.8.83  | 3000          | nodejs 20, npm, build-essential        |

---

## 0. Antes de qualquer VM (Console AWS)

1. VPC `academia-vpc` — `10.0.0.0/20`, DNS habilitado.
2. Sub-redes: `academia-db` `10.0.8.0/24`, `academia-app` `10.0.8.0/24`.
3. Internet Gateway anexado; route table `0.0.0.0/0 → igw` nas duas sub-redes.
4. Security Groups:

| SG | Porta | Origem |
|----|-------|--------|
| `sg-academia-proxy` | 22 | `MEU_IP/32` |
| `sg-academia-proxy` | 443 | `0.0.0.0/0`, `::/0` |
| `sg-academia-app` | 22 | `MEU_IP/32` |
| `sg-academia-app` | 3000 | `sg-academia-proxy` |
| `sg-academia-db` | 22 | `MEU_IP/32` |
| `sg-academia-db` | 3306 | `sg-academia-app` |

Porta 80 não é aberta em grupo nenhum.

5. Três EC2 `t3.micro`, AMI **Ubuntu Server 24.04 LTS**, mesma key pair.
   Defina o IP privado em *Configure Network Interfaces → Primary private IPv4*.
6. Sem Elastic IP: a VM 02 usa IP publico dinamico e o DuckDNS acompanha a mudanca por timer systemd.

---

## 1. Preparo igual nas três VMs

Rode isto em cada uma logo após o primeiro SSH:

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl wget ca-certificates gnupg unzip htop ufw
sudo timedatectl set-timezone America/Sao_Paulo
```

Hostname:

```bash
sudo hostnamectl set-hostname academia-db     # VM 01
sudo hostnamectl set-hostname academia-proxy  # VM 02
sudo hostnamectl set-hostname academia-app    # VM 03
```

Chave SSH e acesso administrativo (sem senha, sem root):

```bash
sudo mkdir -p /home/ubuntu/.ssh
sudo chmod 700 /home/ubuntu/.ssh
sudo chmod 600 /home/ubuntu/.ssh/authorized_keys

sudo tee /etc/ssh/sshd_config.d/99-academia.conf >/dev/null <<'EOF'
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
X11Forwarding no
EOF

sudo systemctl restart ssh
```

Atualizações automáticas de segurança:

```bash
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

---

## 2. VM 01 — servidor de banco de dados (MySQL)

### 2.1 Instalar

```bash
sudo apt install -y mysql-server mysql-client
sudo systemctl enable --now mysql
mysql --version          # mysql  Ver 8.0.xx for Ubuntu on x86_64
sudo systemctl status mysql
```

Pacotes extras úteis:

```bash
sudo apt install -y mysql-common libmysqlclient-dev
```

### 2.2 Criar banco e usuário da aplicação

```bash
sudo mysql
```

```sql
CREATE DATABASE academia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER 'gym_user'@'10.0.8.%' IDENTIFIED BY '<SENHA_DB>';
GRANT ALL PRIVILEGES ON academia.* TO 'gym_user'@'10.0.8.%';

CREATE USER 'gym_user'@'localhost' IDENTIFIED BY '<SENHA_DB>';
GRANT ALL PRIVILEGES ON academia.* TO 'gym_user'@'localhost';

FLUSH PRIVILEGES;
SELECT user, host FROM mysql.user WHERE user = 'gym_user';
\q
```

### 2.3 Aplicar o schema

No Windows, dentro da pasta do projeto:

```powershell
PS> scp -i CHAVE.pem .\sql\schema.sql ubuntu@<IP_PUBLICO_VM01>:/tmp/schema.sql
```

Na VM:

```bash
sudo mysql academia < /tmp/schema.sql
sudo mysql -e "USE academia; SHOW TABLES;"
```

Saída esperada: `alunos`, `aulas`, `matriculas`, `modalidades`, `planos`, `presencas`, `turmas`, `usuarios`.

### 2.4 Escuta na rede privada

```bash
sudo nano /etc/mysql/mysql.conf.d/mysqld.cnf
```

```text
bind-address = 0.0.0.0
```

```bash
sudo systemctl restart mysql
sudo ss -lntp | grep 3306
```

> `0.0.0.0` é seguro aqui: o SG e o ufw só aceitam 3306 vindo da sub-rede da aplicação.

### 2.5 Firewall local (ufw)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from MEU_IP/32 to any port 22 proto tcp
sudo ufw allow from 10.0.0.0/20 to any port 3306 proto tcp
sudo ufw enable
sudo ufw status numbered
```

### 2.6 Teste

```bash
mysql -h 127.0.0.1 -u gym_user -p -D academia -e "SELECT DATABASE(), VERSION();"
```

---

## 3. VM 02 — proxy reverso (Nginx + TLS)

### 3.1 Instalar

```bash
sudo apt install -y nginx certbot
sudo systemctl enable --now nginx
nginx -v           # nginx/1.24.0 (Ubuntu)
certbot --version
```

### 3.2 DuckDNS antes do certificado

O dominio mt-gym.duckdns.org e atualizado por um timer systemd
(veja DEPLOY-AWS.md, PASSO 7). Confirme que ele aponta para o IP publico atual:

\powershell
PS> nslookup mt-gym.duckdns.org 8.8.8.8
\\n
### 3.3 Certificado TLS com DNS-01 (porta 80 fica fechada)

\ash
sudo apt install -y certbot python3-certbot-dns-duckdns
sudo certbot certonly \\
  --authenticator dns-duckdns \\
  --dns-duckdns-credentials ~/duckdns/duckdns.ini \\
  --dns-duckdns-propagation-seconds 60 \\
  -d mt-gym.duckdns.org
sudo certbot renew --dry-run
\\n
Arquivos gerados:

\ash
sudo ls -l /etc/letsencrypt/live/mt-gym.duckdns.org/
# fullchain.pem  privkey.pem  chain.pem  cert.pem
\\n
### 3.4 Configuração do Nginx

No Windows:

```powershell
PS> scp -i CHAVE.pem .\deploy\nginx-academia.conf ubuntu@<IP_PUBLICO_VM02>:/tmp/nginx-academia.conf
```

Na VM:

```bash
sudo nano /tmp/nginx-academia.conf
```

Ajuste exatamente três linhas:

```text
server_name mt-gym.duckdns.org;
ssl_certificate     /etc/letsencrypt/live/mt-gym.duckdns.org/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/mt-gym.duckdns.org/privkey.pem;
```

Confira o encaminhamento:

```nginx
location / {
    proxy_pass http://10.0.8.83:3000;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Ative e valide:

```bash
sudo cp /tmp/nginx-academia.conf /etc/nginx/sites-available/academia
sudo ln -s /etc/nginx/sites-available/academia /etc/nginx/sites-enabled/academia
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### 3.5 Firewall local (ufw)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from MEU_IP/32 to any port 22 proto tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status numbered
```

Porta 80 não entra.

### 3.6 Teste

```bash
curl -kI https://localhost/
curl -s http://10.0.8.83:3000/health
```

---

## 4. VM 03 — servidor de aplicação (Node.js 20)

### 4.1 Instalar Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo apt install -y build-essential git
node -v        # v20.x
npm -v
```

> O `nodejs` do apt do Ubuntu 24.04 é 18.x. O projeto pede `>=20`, por isso
> use o repositório NodeSource.

### 4.2 Subir o código

No Windows, de dentro da pasta `Projeto Padrão`:

```powershell
PS> scp -i CHAVE.pem -r .\ ubuntu@<IP_PUBLICO_VM03>:/tmp/academia
```

Na VM:

```bash
sudo adduser --system --group --home /opt/academia academia
sudo cp -r /tmp/academia/. /opt/academia/
sudo chown -R academia:academia /opt/academia
cd /opt/academia
sudo -u academia npm ci --omit=dev
```

### 4.3 Variáveis de ambiente

```bash
sudo -u academia cp .env.example .env
sudo -u academia nano .env
```

```text
HOST=0.0.0.0
PORT=3000
NODE_ENV=production
DB_HOST=10.0.8.50
DB_PORT=3306
DB_NAME=academia
DB_USER=gym_user
DB_PASSWORD=<SENHA_DB>
SESSION_SECRET=SECRET_FORTE
SESSION_STORE=memo
```

Para sessão persistente no MySQL, remova `SESSION_STORE=memo`; a tabela
`session` é criada automaticamente pelo `express-mysql-session`.

### 4.4 popular banco e registrar serviço

```bash
sudo -u academia node src/seed.js

sudo cp /opt/academia/deploy/academia.service /etc/systemd/system/academia.service
sudo systemctl daemon-reload
sudo systemctl enable --now academia
sudo systemctl status academia
```

Conteúdo do serviço (já no projeto):

```ini
[Unit]
Description=MT GYM - aplicacao Node.js
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=academia
Group=academia
WorkingDirectory=/opt/academia
EnvironmentFile=/opt/academia/.env
ExecStart=/usr/bin/node src/server.js
Restart=on-failure
RestartSec=5
SyslogIdentifier=academia
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

### 4.5 Firewall local (ufw)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from MEU_IP/32 to any port 22 proto tcp
sudo ufw allow from 10.0.0.0/20 to any port 3000 proto tcp
sudo ufw enable
sudo ufw status numbered
```

### 4.6 Teste

```bash
curl -s http://127.0.0.1:3000/health
# {"status":"ok","db":"ok"}

mysql -h 10.0.8.50 -u gym_user -p -D academia -e "SELECT COUNT(*) FROM presencas;"
sudo journalctl -u academia -f
```

---

## 5. Ordem correta de execução

1. AWS: VPC, subnets, IGW, route table, SGs, EC2, EIP.
2. VM 01: apt → mysql → criar banco/usuário → schema → bind-address → ufw.
3. VM 03: NodeSource → copiar projeto → npm ci → `.env` → seed → systemd → ufw.
4. DNS: DuckDNS atualizado por timer; certificado via certbot-dns-duckdns.
5. VM 02: apt → certbot → nginx → ufw.
6. Validação: health, curl externo, login, chamada, frequência.

---

## 6. Validação final (tudo alongado)

```bash
# VM 01
sudo systemctl is-active mysql
sudo ss -lntp | grep 3306

# VM 03
sudo systemctl is-active academia
curl -s http://127.0.0.1:3000/health

# VM 02
sudo systemctl is-active nginx
sudo nginx -t
curl -kI https://localhost/
```

```powershell
PS> curl.exe -I https://mt-gym.duckdns.org
PS> curl.exe -s https://mt-gym.duckdns.org/health
```

Navegador:

- `aluno@academia.local` / `academia123` → `/dashboard` e `/frequencias`
- `admin@academia.local` / `academia123` → `/admin/presencas` → marcar presença → recarregar `/frequencias`

---

## 7. Diagnóstico rápido

| Sintoma | Onde olhar | Comando |
|---------|-----------|---------|
| 502 no navegador | VM 03 | `curl http://10.0.8.83:3000/health` na VM 02 |
| health degraded | VM 01 + SG | `mysql -h 10.0.8.50 -u gym_user -p` na VM 03 |
| Access denied MySQL | VM 01 | `SELECT user,host FROM mysql.user;` |
| Timeout no domínio | VM 02 | `curl.exe -I https://mt-gym.duckdns.org`; A record |
| Certbot falha | DNS | `nslookup -type=TXT _acme-challenge.mt-gym.duckdns.org` |
| Nginx falha no teste | VM 02 | `sudo nginx -t`; caminhos dos `.pem` |
| Sessão some | VM 03 | remover `SESSION_STORE=memo`, `systemctl restart academia` |

Logs:

```bash
sudo journalctl -u academia -f               # VM 03
sudo tail -f /var/log/nginx/error.log        # VM 02
sudo tail -f /var/log/mysql/error.log        # VM 01
```
