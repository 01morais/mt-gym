# MT GYM — Handoff do Projeto

> **Documento de continuidade.** Leia primeiro para retomar o trabalho sem redescobrir o ambiente.
> Última atualização: **01/12/2026** — aplicação no ar, pendências de rede resolvidas e nova área do cliente pronta para publicar na VM 03.

---

## 1. Estado atual

| Item | Situação |
|---|---|
| Site público | **No ar** em <https://mt-gym.duckdns.org> |
| Login do aluno | Funcionando (`aluno@academia.local` / `academia123`) |
| Ponte VM 02 → VM 03:3000 | **Resolvida** (`HTTP 200` + `{"status":"ok","db":"ok"}`) |
| SSH nas VMs | **Resolvido** (UFW da VM 02 sem a porta 22) |
| HTTPS 443 | **Resolvido** (UFW da VM 02 sem a porta 443) |
| DuckDNS | Aponta para o IP público atual `18.231.79.174` |
| Banco MySQL | `academia` populado; conexão com `allowPublicKeyRetrieval` |
| Código novo (mural, treinos, planos, visual) | **Publicado na VM 03** em 01/12/2026 e validado em produção |
| Migração social | **Aplicada** (3 posts, 12 curtidas, 3 comentários, 3 treinos, 27 itens) |
| Uploads | `/opt/academia/public/uploads` criado com dono `academia:academia` |
| Repositório | <https://github.com/01morais/mt-gym> (tag `v1.0.0`) |

---

## 2. Infraestrutura

| VM | Papel | IP privado | IP público | Security Group |
|---|---|---|---|---|
| VM 01 | MySQL 8 | `10.0.8.50` | — (privada) | `sg-academia-db` |
| VM 02 | Nginx + TLS | `10.0.0.162` | `18.231.79.174` (dinâmico) | `sg-academia-proxy` |
| VM 03 | Node/Express :3000 | `10.0.8.83` | — (privada) | `sg-academia-app` |

- **VPC:** `10.0.0.0/20` (cobre `10.0.0.0` a `10.0.15.255`).
- **Subnets:** VM 02 na pública (`10.0.0.x`); VM 01 e VM 03 nas privadas (`10.0.8.x`).
- **Roteamento:** rota `local` da VPC ativa nas duas route tables.
- **IP dinâmico:** a VM 02 **não usa Elastic IP** (critério da atividade). O DuckDNS é atualizado por timer systemd.
- **Domínio:** `mt-gym.duckdns.org` → `18.231.79.174`.
- **Certificado:** `/etc/letsencrypt/live/mt-gym.duckdns.org/` na VM 02, emissão DNS-01 via `certbot-dns-duckdns`.

### Security Groups (estado correto)

| SG | Porta | Origem |
|---|---|---|
| `sg-academia-proxy` | 443 | `0.0.0.0/0` |
| `sg-academia-proxy` | 22 | IP do operador |
| `sg-academia-app` | 3000 | `10.0.0.0/20` (ou `sg-academia-proxy`) |
| `sg-academia-db` | 3306 | `10.0.0.0/20` (ou `sg-academia-app`) |

> **Cuidado:** já aconteceu duas vezes de a regra ser criada com `0.0.0.0/24` em vez de `0.0.0.0/0` (ou `10.0.0.0/20`). Essa faixa minúscula não cobre a VPC e derruba a comunicação.

---

## 3. Identificadores técnicos (NÃO renomear)

`academia` é o identificador em todos os níveis:

- banco de dados: `academia`
- usuário do SO: `academia`
- serviço systemd: `academia.service`
- site do Nginx: `/etc/nginx/sites-available/academia`
- diretório da aplicação: `/opt/academia`

Apenas a **marca visível** é "MT GYM".

---

## 4. Credenciais

> Este documento vai para o repositório público. As senhas reais ficam no `.env` das VMs e no cofre da equipe.

| Recurso | Valor |
|---|---|
| Banco | `academia` em `10.0.8.50:3306` |
| Usuário MySQL | `gym_user` |
| Senha MySQL | definida no `.env` da VM 03 (`DB_PASSWORD`) |
| `.env` da VM 03 | `/opt/academia/.env` |
| DuckDNS token | **remover do histórico e regenerar no painel**; o script fica em `/usr/local/bin/duckdns-update.sh` |

**Contas de demonstração** (senha `academia123`):

- Aluno: `aluno@academia.local`
- Aluna: `carla@academia.local`
- Aluno: `thiago@academia.local`
- Administração: `admin@academia.local`

---

## 5. O que foi corrigido nesta rodada

| Sintoma | Causa raiz | Correção |
|---|---|---|
| SSH recusado na VM 02 | UFW com `Default: deny` e sem `22/tcp` | `sudo ufw allow 22/tcp` |
| Site fora na 443 | UFW sem `443/tcp` | `sudo ufw allow 443/tcp` |
| Bridge VM 02 → VM 03 em timeout | SG `sg-academia-app` com origem `0.0.0.0/24` | origem alterada para `10.0.0.0/20` |
| `/health` retornava `db: erro` | MySQL 8 com `caching_sha2_password` sem TLS | `allowPublicKeyRetrieval: true` em `src/db.js` |
| DuckDNS no IP antigo | IP público dinâmico mudou | timer `duckdns-update.service` atualizou |
| Sessão em MemoryStore | `.env` de produção com `SESSION_STORE=memo` | valor esvaziado; store MySQL + tabela `session` criada |
| Descrição do systemd divergente | unidade antiga instalada | `deploy/academia.service` copiado e `daemon-reload` |
| Diagnóstico sem SSH | UFW bloqueava tudo | acesso via **AWS SSM Session Manager** |

Comandos aplicados na VM 02:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 443/tcp
sudo ufw reload
sudo ufw status verbose
```

---

## 6. Novidades da versão atual (a publicar)

### Área pública
- Landing page em `/` com vitrine, números reais do banco, modalidades, planos e prévia da comunidade.
- `/planos` com benefícios, comparativo, grade semanal e FAQ.
- `/matricula`: cadastro online com escolha de plano, criação do login e entrada automática na área do aluno.
- Ilustrações SVG próprias em `public/img/`.

### Área do aluno
- `/mural`: feed com upload de foto, legenda, curtidas, comentários e exclusão da própria postagem.
- `/treino`: ficha organizada por dia, com séries, repetições, descanso e impressão.
- Atalhos para mural, treino e planos no dashboard.
- Navegação atualizada e layout responsivo.

### Área administrativa
- `/admin/alunos/novo`: matrícula completa — cria usuário (bcrypt), gera matrícula `ANO-0000`, vincula plano, inscreve em turmas com validação de vagas e gera a ficha padrão opcionalmente.
- `/admin/alunos/:id`: edição de plano, telefone, situação (ativo/inativo) e turmas do aluno.
- `/admin/treinos`: situação das fichas e geração do plano padrão (16 exercícios em 4 dias).
- Moderação do mural.
- Menu com atalho para Treinos e Mural.

### Backend
- Novas rotas: `public.routes.js`, `matricula.routes.js`, `social.routes.js`, `treino.routes.js`.
- Matrícula pública: `GET/POST /matricula` com validação, honeypot e limite de 10 cadastros por IP/hora; cria usuário, aluno e ficha padrão em transação e já autentica o aluno.
- Matrícula administrativa: `POST /admin/alunos`, `POST /admin/alunos/:id`, `POST /admin/alunos/:id/turmas` (transação com rollback e checagem de duplicidade).
- Upload com `multer` (JPG/PNG/WEBP/GIF, 6 MB, nome aleatório, SVG bloqueado).
- Tabelas novas: `postagens`, `post_curtidas`, `post_comentarios`, `treinos`, `treino_itens`.
- Testes: **40/40** verificações e **16 telas** renderizadas.

---

## 7. Atualizar a VM 03

> **Última execução:** 01/12/2026, via `scripts/deploy-remoto.ps1`.
> Resultado: serviço `academia` ativo, `/health` com `db: ok`, migração aplicada,
> login do aluno e do admin validados, mural/treino/admin respondendo em produção.

### Opção A — automatizada (recomendada)

1. Envie o projeto para a VM 03 (git, `scp` ou ProxyJump).
2. Rode:

```bash
sudo bash deploy/update.sh /caminho/do/projeto
```

O script preserva `.env` e `public/uploads`, instala dependências, aplica a migração (via `scripts/migrar.js`) e reinicia o serviço.

Do Windows, use:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy-remoto.ps1 `
  -Key "$HOME\Downloads\Matheus\Vm-03-app.pem" `
  -ProxyKey "$HOME\Downloads\Matheus\Vm-02-proxy.pem" `
  -ProxyHost "ubuntu@mt-gym.duckdns.org" `
  -AppHost "ubuntu@10.0.8.83"
```

> As VMs podem usar pares de chaves diferentes: `-ProxyKey` autentica na VM 02 e
> `-Key` na VM 03. Se as duas usarem a mesma chave, informe apenas `-Key`.
> Ajuste o usuário se a AMI não usar `ubuntu`.

### Opção B — manual

Na **VM 03**:

```bash
cd /tmp
git clone https://github.com/01morais/mt-gym.git mt-gym
sudo rsync -a --delete \
  --exclude '.env' --exclude 'node_modules' --exclude '.git' \
  --include '/public/uploads/seed/***' --exclude '/public/uploads/*' \
  /tmp/mt-gym/ /opt/academia/

sudo mkdir -p /opt/academia/public/uploads
sudo chown -R academia:academia /opt/academia

cd /opt/academia
sudo -u academia npm ci --omit=dev

sudo systemctl restart academia
sleep 2
curl -s http://127.0.0.1:3000/health
```

Saída esperada:

```json
{"status":"ok","db":"ok"}
```

### Aplicar a migração social

A VM 03 pode não ter o cliente MySQL. O script `scripts/migrar.js` usa o próprio `mysql2` da aplicação, sem depender do binário `mysql`:

```bash
cd /opt/academia
sudo -u academia node scripts/migrar.js sql/migration-social.sql
```

Alternativa a partir da VM 01 (com cliente MySQL):

```bash
mysql -u gym_user -p academia < /caminho/migration-social.sql
```

A migração é idempotente.

Verificação rápida:

```sql
USE academia;
SHOW TABLES LIKE 'postagens';
SHOW TABLES LIKE 'treino_itens';
SELECT COUNT(*) FROM postagens;
```

---

## 8. Verificação final

Na **VM 03**:

```bash
sudo systemctl status academia --no-pager | head -4
curl -s http://127.0.0.1:3000/health
sudo ss -tlnp | grep 3000
```

Na **VM 02**:

```bash
sudo nginx -t
curl -kI https://localhost/
curl -k -s https://localhost/health
```

No **Windows**:

```powershell
curl.exe -sI https://mt-gym.duckdns.org
curl.exe -s  https://mt-gym.duckdns.org/health
```

Esperado: `HTTP/2 200` e `{"status":"ok","db":"ok"}`.

Teste funcional do mural:

1. Entrar como `aluno@academia.local`.
2. Abrir `/mural`, publicar uma foto.
3. Curtir e comentar.
4. Entrar como admin e confirmar que a publicação aparece para moderação.

---

## 9. Operação e manutenção

```bash
# logs
sudo journalctl -u academia -f                    # VM 03
sudo tail -f /var/log/nginx/error.log             # VM 02
sudo tail -f /var/log/mysql/error.log             # VM 01

# backup do banco
mysqldump -u root -p academia > backup_$(date +%F).sql

# renovação do certificado (DNS-01)
sudo certbot renew --dry-run

# atualização do DuckDNS
sudo systemctl start duckdns-update.service
nslookup mt-gym.duckdns.org 8.8.8.8
```

### Uploads

As fotos ficam em `/opt/academia/public/uploads` e **não são versionadas**. Inclua essa pasta no backup:

```bash
tar -czf uploads_$(date +%F).tar.gz -C /opt/academia/public uploads
```

O Nginx já está configurado com `client_max_body_size 10m;`.

---

## 10. Pendências e melhorias

| Prioridade | Item |
|---|---|
| Alta | Regenerar o token do DuckDNS (foi exposto em chat) |
| Média | Integrar pagamento/aprovação na matrícula online (hoje o acesso é liberado na hora) |
| Média | Restringir SSH 22 ao IP do operador também no SG (hoje o UFW libera para qualquer origem) |
| Média | Remover a regra 443 do `sg-academia-app` (a 443 pertence só à proxy) |
| Baixa | Tela de edição da ficha de treino pelo admin |
| Baixa | Aprovação de postagens antes de aparecerem no mural |
| Baixa | Paginação do mural e histórico |
| Baixa | Envio de e-mail de boas-vindas ao matricular (hoje a senha inicial é combinada no balcão) |

### Alinhar o systemd (aplicado em 01/12/2026)

```bash
sudo cp /opt/academia/deploy/academia.service /etc/systemd/system/academia.service
sudo systemctl daemon-reload
sudo systemctl restart academia
```

A descrição do serviço agora é `MT GYM - aplicacao Node.js` e o `.env` de produção
usa a sessão no MySQL (`SESSION_STORE=` vazio), sem o aviso de `MemoryStore`.

### Ajustar o nome do admin no banco

```bash
mysql -h 10.0.8.50 -u gym_user -p -D academia -e \
  "UPDATE usuarios SET nome='Administracao MT GYM' WHERE email='admin@academia.local';"
```

---

## 11. Diagnóstico rápido

| Sintoma | Onde olhar |
|---|---|
| Site não abre | DNS (`nslookup`), SG da VM 02 (443), UFW da VM 02 |
| `502 Bad Gateway` | App parada na VM 03 ou `proxy_pass` errado |
| `504 Gateway Timeout` | UFW/SG entre VM 02 e VM 03 na 3000 |
| `db: erro` no health | MySQL parado, SG 3306, senha ou `caching_sha2_password` |
| Upload falha | Permissão em `public/uploads`, tamanho > 6 MB ou formato não aceito |
| Mural vazio com erro de tabela | Migração social não aplicada |
| SSH recusado | UFW da VM, SG ou IP público alterado |

---

## 12. Histórico resumido

1. Projeto original com foco em frequência (aluno/admin).
2. Deploy nas três VMs; bloqueio inicial na ponte VM 02 → VM 03.
3. Diagnóstico via SSM: UFW da VM 02 bloqueando 22/443.
4. Correção do SG com origem `0.0.0.0/24` → `10.0.0.0/20`.
5. Correção do `caching_sha2_password` no `mysql2`.
6. DuckDNS atualizado para o novo IP dinâmico.
7. Rebranding visual completo e nova área do cliente (vitrine, planos, mural e treino).
8. Automação de deploy (`deploy/update.sh` + `deploy-remoto.ps1`) e testes ampliados.
