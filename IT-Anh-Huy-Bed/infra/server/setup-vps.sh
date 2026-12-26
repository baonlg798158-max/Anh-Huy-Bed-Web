#!/usr/bin/env bash
# Chuẩn bị VPS Ubuntu 24.04 mới (chạy bằng root, 1 lần):
#   bash setup-vps.sh <ten_user> "<ssh-public-key>"
set -euo pipefail
USER_NAME="${1:?ten user}"; PUBKEY="${2:?ssh public key}"

timedatectl set-timezone Asia/Ho_Chi_Minh
apt-get update && apt-get -y upgrade
apt-get install -y ca-certificates curl ufw fail2ban unattended-upgrades rclone git

# Swap 4GB (tránh hết RAM lúc build)
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Docker chính chủ
curl -fsSL https://get.docker.com | sh

# User deploy, đăng nhập bằng SSH key
id "$USER_NAME" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$USER_NAME"
usermod -aG sudo,docker "$USER_NAME"
install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" /home/$USER_NAME/.ssh
echo "$PUBKEY" > /home/$USER_NAME/.ssh/authorized_keys
chown "$USER_NAME:$USER_NAME" /home/$USER_NAME/.ssh/authorized_keys; chmod 600 /home/$USER_NAME/.ssh/authorized_keys

# Tắt đăng nhập root và mật khẩu qua SSH
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/; s/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh || systemctl restart sshd

# Tường lửa: chỉ SSH + web
ufw default deny incoming; ufw default allow outgoing
ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw allow 443/udp
ufw --force enable

mkdir -p /opt/anhhuy && chown "$USER_NAME:$USER_NAME" /opt/anhhuy
echo "Xong. Đăng nhập lại bằng: ssh $USER_NAME@<IP_VPS>"
