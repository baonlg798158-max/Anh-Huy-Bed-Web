#!/usr/bin/env bash
# Khôi phục DB từ file dump. CẢNH BÁO: ghi đè dữ liệu hiện tại.
#   ./infra/backup/pg-restore.sh backups/anhhuy_bed-20261215-0200.dump
set -euo pipefail
[ $# -eq 1 ] || { echo "Dùng: $0 <file.dump>"; exit 1; }
APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$APP_DIR"
set -a; . ./.env; set +a
read -r -p "Ghi đè database ${POSTGRES_DB}? Gõ YES để tiếp tục: " ok
[ "$ok" = "YES" ] || exit 1
trap 'docker compose -f docker-compose.prod.yml start backend || true' EXIT
docker compose -f docker-compose.prod.yml stop backend
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner < "$1" || echo "Cảnh báo từ pg_restore (kiểm tra log ở trên)"
echo "Đã khôi phục từ $1"
