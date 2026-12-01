#!/usr/bin/env bash
# =============================================================
# MT GYM - atualizacao da VM 03 (aplicacao)
#
# Uso:
#   sudo bash deploy/update.sh /caminho/do/projeto
#
# O script preserva /opt/academia/.env e as fotos enviadas pelos alunos
# em /opt/academia/public/uploads.
# =============================================================
set -euo pipefail

ORIGEM="${1:-}"
DESTINO="${DESTINO:-/opt/academia}"
SERVICO="${SERVICO:-academia}"

if [ -z "$ORIGEM" ] || [ ! -d "$ORIGEM" ]; then
  echo "Uso: sudo bash deploy/update.sh /caminho/do/projeto"
  exit 1
fi

if [ "$(id -u)" -ne 0 ]; then
  echo "Execute com sudo."
  exit 1
fi

if ! id academia >/dev/null 2>&1; then
  echo "Usuario 'academia' nao existe nesta VM."
  exit 1
fi

ORIGEM="$(cd "$ORIGEM" && pwd)"

echo "==> Origem:  $ORIGEM"
echo "==> Destino: $DESTINO"

if [ "$ORIGEM" != "$DESTINO" ]; then
  if ! command -v rsync >/dev/null 2>&1; then
    echo "==> Instalando rsync"
    apt-get update -qq
    apt-get install -y -qq rsync
  fi

  echo "==> Sincronizando codigo (preservando .env e uploads)"
  rsync -a --delete \
    --exclude='.env' \
    --exclude='node_modules' \
    --exclude='.git' \
    --include='/public/uploads/seed/' \
    --include='/public/uploads/seed/***' \
    --exclude='/public/uploads/*' \
    "$ORIGEM"/ "$DESTINO"/
fi

mkdir -p "$DESTINO/public/uploads/seed"
chown -R academia:academia "$DESTINO"

cd "$DESTINO"

echo "==> Instalando dependencias de producao"
sudo -u academia npm ci --omit=dev || sudo -u academia npm install --omit=dev

# Carrega DB_HOST, DB_USER, DB_PASSWORD... do .env da VM
if [ -f "$DESTINO/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$DESTINO/.env"
  set +a
fi

if [ -f sql/migration-social.sql ]; then
  echo "==> Aplicando migracao social"
  sudo -u academia node scripts/migrar.js sql/migration-social.sql
else
  echo "==> Migracao social nao encontrada; seguindo."
fi

echo "==> Reiniciando $SERVICO"
systemctl restart "$SERVICO"

PORTA="${PORT:-3000}"
echo "==> Validando http://127.0.0.1:${PORTA}/health"
ok=0
for tentativa in $(seq 1 20); do
  if curl -fsS --max-time 5 "http://127.0.0.1:${PORTA}/health"; then
    ok=1
    break
  fi
  sleep 1
done

if [ "$ok" -ne 1 ]; then
  echo
  echo "Healthcheck falhou. Ultimas linhas do servico:"
  journalctl -u "$SERVICO" -n 30 --no-pager || true
  exit 1
fi

echo
echo "==> Status do servico"
systemctl --no-pager --lines=4 status "$SERVICO" || true

echo
echo "Atualizacao concluida."
