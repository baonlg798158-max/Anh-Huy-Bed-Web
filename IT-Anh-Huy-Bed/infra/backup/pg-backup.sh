#!/usr/bin/env bash
# Sao lưu PostgreSQL hằng đêm: dump nén -> ./backups (giữ 7 bản) -> upload lên Cloudflare R2.
# Cài cron (chạy 2h sáng giờ VN):
#   crontab -e
#   0 2 * * * /opt/anhhuy/infra/backup/pg-backup.sh >> /var/log/anhhuy-backup.log 2>&1
# Cần rclone với remote tên "r2" (xem docs/deploy/DEPLOY.md, mục Sao lưu).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$APP_DIR"
set -a; . ./.env; set +a

STAMP="$(TZ=Asia/Ho_Chi_Minh date +%Y%m%d-%H%M)"
FILE="backups/anhhuy_bed-${STAMP}.dump"
mkdir -p backups

docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 6 > "$FILE"

# Kiểm tra file dump đọc được
docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -l < "$FILE" > /dev/null

# Giữ 7 bản gần nhất trên VPS
ls -1t backups/anhhuy_bed-*.dump | tail -n +8 | xargs -r rm -f

if command -v rclone >/dev/null 2>&1; then
  rclone copy "$FILE" "r2:${R2_BACKUP_BUCKET}/postgres/" --s3-no-check-bucket
  rclone delete "r2:${R2_BACKUP_BUCKET}/postgres/" --min-age "${BACKUP_KEEP_DAYS:-30}d"
  echo "$(date -Is) OK ${FILE} -> r2:${R2_BACKUP_BUCKET}"
else
  echo "$(date -Is) WARN rclone chưa cài, chỉ lưu tại VPS: ${FILE}"
fi
