# MT GYM

**Sistema de academia com área do aluno, planos, ficha de treino e mural da comunidade.**
Projeto final da disciplina **Redes e Cloud** — três VMs na AWS, sem containers, Nginx como proxy reverso e HTTPS apenas na porta 443.

[![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Nginx](https://img.shields.io/badge/Nginx-1.24-009639?logo=nginx&logoColor=white)](https://nginx.org/)
[![Ubuntu](https://img.shields.io/badge/Ubuntu-24.04-E95420?logo=ubuntu&logoColor=white)](https://ubuntu.com/)
[![Tests](https://img.shields.io/badge/testes-26%2F26-4ade80)](#testes-automatizados)
[![Deploy](https://img.shields.io/badge/deploy-AWS-FF9900?logo=amazonaws&logoColor=white)](#implanta%C3%A7%C3%A3o-na-aws)

> **No ar:** <https://mt-gym.duckdns.org>

---

## Para a banca avaliadora

Se você está avaliando o projeto, este é o roteiro mais rápido:

| Passo | O que abrir | O que observar |
|---|---|---|
| 1 | <https://mt-gym.duckdns.org> | Vitrine pública da academia, modalidades, planos e prévia da comunidade |
| 2 | <https://mt-gym.duckdns.org/planos> | Planos, comparativo, grade semanal e perguntas frequentes |
| 3 | `/matricula` | Escolher um plano, preencher os dados e criar o próprio login na hora |
| 4 | `/login` com `aluno@academia.local` / `academia123` | Dashboard de frequência, mural com fotos, ficha de treino e agenda |
| 5 | `/login` com `admin@academia.local` / `academia123` | Gestão de alunos, chamada, turmas, planos de treino e moderação do mural |
| 6 | `https://mt-gym.duckdns.org/health` | Resposta `{"status":"ok","db":"ok"}` provando app + MySQL |

**Credenciais de demonstração**

| Perfil | E-mail | Senha |
|---|---|---|
| Aluno | `aluno@academia.local` | `academia123` |
| Aluno | `carla@academia.local` | `academia123` |
| Aluno | `thiago@academia.local` | `academia123` |
| Administração | `admin@academia.local` | `academia123` |

O que está funcionando: login com sessão, controle de papel (aluno/admin), matrícula online pelo site, matrícula de novos alunos pela administração, frequência calculada no banco, chamada, mural com upload de fotos, curtidas, comentários, exclusão das próprias postagens, ficha de treino por dia, planos públicos e HTTPS com certificado válido.

---

## Sobre o projeto

A MT GYM é uma academia fictícia usada como cenário do trabalho. O sistema resolve três necessidades:

1. **Aluno** — saber se está indo às aulas, acompanhar a ficha de treino e interagir com a comunidade.
2. **Administração** — registrar chamada, acompanhar a frequência de cada aluno e gerar fichas de treino.
3. **Visitante** — conhecer a academia e comparar os planos antes de se matricular.

A identidade visual foi construída do zero em CSS, sem frameworks de front-end. As telas são renderizadas no servidor com EJS.

---

## Funcionalidades

### Área pública
- Vitrine da academia com números reais do banco (alunos, turmas, modalidades, check-ins).
- Página de planos com benefícios, comparativo e grade de horários.
- **Matrícula online**: o visitante escolhe o plano, informa nome, e-mail, telefone e senha, e cria o próprio acesso na hora.
- Prévia do mural da comunidade.

### Área do aluno
- Login com e-mail e senha (hash bcrypt).
- Dashboard com percentual de presença, faltas, aderência ao plano e gráfico dos últimos 6 meses.
- Relatório completo de frequência e histórico de chamadas.
- Grade semanal das turmas matriculadas e próximas aulas.
- **Mural da comunidade**: publicar foto com legenda, curtir, comentar e excluir a própria postagem.
- **Meu treino**: ficha organizada por dia, com séries, repetições e descanso; opção de imprimir.

### Área administrativa
- Frequência consolidada de todos os alunos.
- **Matrícula de novos alunos**: cria o acesso, gera a matrícula `ANO-0000`, vincula plano, inscreve em turmas com controle de vagas e pode gerar a ficha de treino na hora.
- Edição do plano, telefone, situação (ativo/inativo) e turmas de cada aluno.
- Detalhe individual com histórico.
- Chamada por data e gravação de presença/falta.
- Grade completa de turmas.
- **Planos de treino**: situação de cada aluno e geração de ficha padrão.
- Moderação do mural (remoção de qualquer publicação).

---

## Arquitetura

```text
                         Internet
                            │
                     HTTPS 443 (única porta pública)
                            │
        ┌───────────────────▼───────────────────┐
        │  VM 02 — Nginx (proxy reverso + TLS)  │
        │  pública 18.231.79.174              │
        │  privada 10.0.0.162                   │
        └───────────────────┬───────────────────┘
                            │ HTTP 3000 (rede privada)
        ┌───────────────────▼───────────────────┐
        │  VM 03 — Node.js 20 + Express + EJS   │
        │  privada 10.0.8.83:3000               │
        │  serviço systemd "academia"           │
        └───────────────────┬───────────────────┘
                            │ MySQL 3306 (rede privada)
        ┌───────────────────▼───────────────────┐
        │  VM 01 — MySQL 8                      │
        │  privada 10.0.8.50                    │
        │  banco "academia"                     │
        └───────────────────────────────────────┘
```

- **VPC:** `10.0.0.0/20` — VM 02 na subnet pública, VM 01 e VM 03 nas privadas.
- **IP público dinâmico:** a VM 02 não usa Elastic IP. O DuckDNS é atualizado por um timer systemd.
- **TLS:** certificado Let's Encrypt emitido por DNS-01 (`certbot-dns-duckdns`), renovação sem abrir a porta 80.
- **Sem containers:** Node, MySQL e Nginx instalados diretamente no Ubuntu Server 24.04.

### Requisitos do edital × implementação

| Requisito | Como foi atendido |
|---|---|
| Três VMs em uma VPC | VM 01 (banco), VM 02 (proxy) e VM 03 (aplicação) na VPC `10.0.0.0/20` |
| Ubuntu Server 24.04 | As três instâncias rodam 24.04 LTS |
| Sem Docker/containers | Serviços nativos via `apt` + `systemd` |
| Nginx como proxy reverso | `proxy_pass http://10.0.8.83:3000` na VM 02 |
| HTTPS somente na 443 | Porta 80 fechada no Security Group e no UFW |
| Domínio DuckDNS | `mt-gym.duckdns.org` atualizado por timer |
| Acesso SSH por chave | `authorized_keys` nas três VMs; senha desabilitada |
| IP público dinâmico | Sem Elastic IP; DuckDNS acompanha o IP da VM 02 |
| Banco separado da aplicação | MySQL na VM 01, acessível apenas pela VM 03 |
| Identificadores técnicos preservados | `academia` no banco, usuário do SO, serviço, site Nginx e `/opt/academia` |

---

## Segurança

- **HTTPS obrigatório** com TLS 1.2/1.3 e HSTS; a porta 80 não existe na configuração do Nginx.
- **Security Groups encadeados**: 443 aberto ao mundo apenas na VM 02; 3000 liberado apenas para o SG da proxy; 3306 apenas para o SG da aplicação.
- **UFW** ativo nas três VMs com regras mínimas (22 restrito, 443 público, 3000/3306 internos).
- **Senhas** com `bcryptjs`; sessão em cookie `httpOnly`, `secure` em produção e `sameSite=lax`.
- **SQL parametrizado** em todas as consultas (`mysql2` com prepared statements).
- **Upload controlado**: apenas JPG/PNG/WEBP/GIF, limite de 6 MB, nome aleatório gerado no servidor e SVG bloqueado para evitar XSS.
- **Autorização por papel** em todas as rotas de aluno e administração; exclusão de postagem restrita ao autor ou admin.
- **Matrícula online protegida** contra cadastros automatizados: honeypot invisível, limite de 10 cadastros por IP/hora e validação de e-mail/senha no servidor.
- **Cabeçalhos** de segurança no Nginx: HSTS, `X-Content-Type-Options`, `X-Frame-Options` e `Referrer-Policy`.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 20 |
| Web | Express 4 + EJS (server-side rendering) |
| Banco | MySQL 8 + `mysql2/promise` |
| Sessão | `express-session` + `express-mysql-session` (produção) |
| Upload | `multer` |
| Hash | `bcryptjs` |
| Proxy/TLS | Nginx 1.24 + Let's Encrypt |
| Infra | AWS EC2 + VPC + Security Groups + UFW |
| DNS | DuckDNS + timer systemd |

---

## Rodar localmente

Pré-requisitos: Node.js 20+ e MySQL 8.

```bash
git clone https://github.com/01morais/mt-gym.git
cd mt-gym
cp .env.example .env          # ajuste DB_HOST, DB_USER e DB_PASSWORD
npm install
mysql -u root -p academia < sql/schema.sql
npm run seed
npm run start:local           # http://127.0.0.1:3000
```

O modo local escuta em `127.0.0.1` e usa `MemoryStore` (`SESSION_STORE=memo`) para não exigir a tabela de sessão.

Para habilitar o mural e as fichas de treino em um banco já existente:

```bash
npm run db:migrate
```

A migração é **idempotente**: pode ser executada mais de uma vez sem duplicar dados.

---

## Implantação na AWS

O runbook completo está em [`DEPLOY-AWS.md`](DEPLOY-AWS.md) e o estado operacional em [`HANDOFF.md`](HANDOFF.md).

### Atualização automatizada da VM 03

Depois de enviar o projeto para a VM 03 (via `git clone`, `scp` ou ProxyJump), execute:

```bash
sudo bash deploy/update.sh /caminho/do/projeto
```

O script:

1. sincroniza o código para `/opt/academia` preservando `.env` e `public/uploads`;
2. ajusta permissões da pasta de uploads;
3. instala dependências de produção (`npm ci --omit=dev`);
4. aplica a migração social via `scripts/migrar.js`;
5. reinicia o serviço `academia`;
6. valida `http://127.0.0.1:3000/health`.

Do Windows, o envio pode ser feito em um comando com ProxyJump:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy-remoto.ps1 `
  -Key "$HOME\Downloads\Matheus\Vm-03-app.pem" `
  -ProxyKey "$HOME\Downloads\Matheus\Vm-02-proxy.pem" `
  -ProxyHost "ubuntu@mt-gym.duckdns.org" `
  -AppHost "ubuntu@10.0.8.83"
```

> As VMs podem usar pares de chaves diferentes: `-ProxyKey` autentica na VM 02 e
> `-Key` na VM 03. Se as duas usarem a mesma chave, informe apenas `-Key`.
> Ajuste os usuários (`ubuntu`) conforme a AMI utilizada.

### Aplicar a migração no banco

O script `scripts/migrar.js` usa o próprio `mysql2` da aplicação, sem depender do
binário `mysql`:

```bash
cd /opt/academia
sudo -u academia node scripts/migrar.js sql/migration-social.sql
```

A migração é idempotente e já é executada automaticamente pelo `deploy/update.sh`.

---

## Rotas principais

| Método | Rota | Acesso | Função |
|---|---|---|---|
| GET | `/` | público | Vitrine da academia |
| GET | `/planos` | público | Planos, comparativo e grade |
| GET | `/login` | público | Formulário de login |
| POST | `/login` | público | Autenticação |
| POST | `/logout` | logado | Encerrar sessão |
| GET | `/dashboard` | aluno | Resumo de frequência |
| GET | `/frequencias` | aluno | Relatório e histórico |
| GET | `/aulas` | aluno | Grade e próximas aulas |
| GET | `/mural` | logado | Feed da comunidade |
| GET | `/matricula` | visitante | Formulário de matrícula online |
| POST | `/matricula` | visitante | Criar acesso + aluno + ficha |
| POST | `/mural` | aluno | Publicar foto (multipart) |
| POST | `/mural/:id/curtir` | logado | Curtir/descurtir |
| POST | `/mural/:id/comentar` | logado | Comentar |
| POST | `/mural/:id/excluir` | autor/admin | Excluir publicação |
| GET | `/treino` | aluno | Ficha de treino |
| GET | `/api/frequencia` | aluno | Resumo em JSON |
| GET | `/admin` | admin | Frequência de todos |
| GET | `/admin/alunos/novo` | admin | Formulário de matrícula |
| POST | `/admin/alunos` | admin | Criar aluno + plano + turmas |
| GET | `/admin/alunos/:id` | admin | Histórico individual |
| POST | `/admin/alunos/:id` | admin | Atualizar plano, telefone e situação |
| POST | `/admin/alunos/:id/turmas` | admin | Atualizar turmas do aluno |
| GET/POST | `/admin/presencas` | admin | Chamada e gravação |
| GET | `/admin/turmas` | admin | Grade completa |
| GET | `/admin/treinos` | admin | Gestão de fichas |
| POST | `/admin/treinos/:id/gerar` | admin | Gerar ficha padrão |
| GET | `/health` | interno | Healthcheck app + MySQL |

---

## Testes automatizados

```bash
npm run test:views   # 16 telas EJS renderizadas com dados de exemplo
npm test             # 40 verificações de rotas, sessão, autorização e banco
```

Os testes usam um pool MySQL simulado em memória — não exigem banco instalado na máquina de desenvolvimento. Eles também verificam que não sobrou sintaxe PostgreSQL no código (`$1`, `to_char`, `ON CONFLICT`, `::cast`).

Saída atual:

```text
40/40 verificacoes passaram
16 telas renderizadas sem erro
```

---

## Estrutura

```text
.
├── src/
│   ├── server.js              # Express, sessão, rotas e healthcheck
│   ├── db.js                  # pool MySQL (allowPublicKeyRetrieval)
│   ├── auth.js                # middlewares de autorização
│   ├── upload.js              # multer + validação de imagens
│   ├── treino-modelo.js       # ficha padrão da academia
│   ├── seed.js                # carga inicial de demonstração
│   └── routes/
│       ├── public.routes.js   # vitrine e planos
│       ├── auth.routes.js     # login/logout
│       ├── app.routes.js      # dashboard, frequência, aulas
│       ├── social.routes.js   # mural, curtidas, comentários
│       ├── treino.routes.js   # ficha do aluno
│       └── admin.routes.js    # administração
├── views/                     # templates EJS
├── public/
│   ├── css/style.css          # design system e responsividade
│   ├── js/app.js              # menu, contadores e prévia de foto
│   ├── img/                   # ilustrações SVG
│   └── uploads/seed/          # imagens de exemplo do mural
├── sql/
│   ├── schema.sql             # DDL principal
│   └── migration-social.sql   # mural + treinos (idempotente)
├── deploy/
│   ├── nginx-academia.conf
│   ├── academia.service
│   ├── db-bootstrap.sql
│   └── update.sh              # atualização automatizada da VM 03
├── scripts/
│   ├── deploy-remoto.ps1      # envio via ProxyJump a partir do Windows
│   └── windows-firewall.ps1
├── tests/                     # integração e renderização
├── HANDOFF.md                 # estado operacional e histórico
└── DEPLOY-AWS.md              # runbook da infraestrutura
```

---

## Registro do uso de Inteligência Artificial

| Etapa | Uso |
|---|---|
| Modelagem do banco | Estrutura InnoDB (usuários, alunos, turmas, presenças, mural, treinos) |
| Backend Express | Rotas, consultas parametrizadas e middlewares de autorização |
| Frontend EJS/CSS | Design system, telas responsivas, animações e acessibilidade |
| Infraestrutura | Runbook AWS, Nginx, systemd, UFW e script de atualização |
| Documentação | README, handoff e checklist de implantação |

Toda configuração foi revisada e aplicada manualmente; cada serviço foi validado com `curl`, `systemctl status`, `journalctl` e testes automatizados.

---

## Equipe

Projeto desenvolvido para a disciplina **Redes e Cloud**.

- Repositório: <https://github.com/01morais/mt-gym>
- Aplicação: <https://mt-gym.duckdns.org>

> Documento de continuidade e credenciais operacionais: [`HANDOFF.md`](HANDOFF.md).
