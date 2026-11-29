# Pasang AOKI Market di Ubuntu 24.04 (systemd + Nginx + HTTPS)
#
# Jalankan dari folder ini SETELAH folder storefront disalin ke /opt/aoki/storefront:
#   sudo bash install.sh qris.domainanda.com
#
# Skrip ini tidak menyentuh .env. Isi .env lebih dulu, lalu jalankan ulang skrip
# bila perlu mengaktifkan HTTPS.

set -euo pipefail

APP_DIR=/opt/aoki/storefront
APP_USER=aoki
DOMAIN="${1:-}"
NODE_MAJOR=22

if [[ $EUID -ne 0 ]]; then
  echo "Jalankan dengan sudo." >&2
  exit 1
fi

if [[ ! -f "$APP_DIR/server.js" ]]; then
  echo "Folder aplikasi belum ada di $APP_DIR" >&2
  echo "Salin dengan: sudo mkdir -p /opt/aoki && sudo cp -r storefront /opt/aoki/" >&2
  exit 1
fi

if [[ -z "$DOMAIN" || "$DOMAIN" == "qris.example.com" ]]; then
  echo "Peringatan: domain belum diisi. Untuk GoPay/MacroDroid gunakan domain HTTPS publik." >&2
  if [[ -z "$DOMAIN" ]]; then
    echo "Jalankan ulang nanti: sudo bash $APP_DIR/deploy/ubuntu24/install.sh qris.domainanda.com" >&2
  fi
fi

if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "File $APP_DIR/.env belum ada. Salin .env.example lalu isi secret sebelum install." >&2
  exit 1
fi

echo "[1/7] Paket dasar"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl nginx certbot python3-certbot-nginx ufw

echo "[2/7] Node.js $NODE_MAJOR"
if ! command -v node >/dev/null || [[ "$(node -p 'process.versions.node.split(\".\")[0]')" -lt 20 ]]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y -qq nodejs
fi

echo "[3/7] Pengguna sistem $APP_USER"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

ENV_FILE="$APP_DIR/.env"
if ! grep -q '^TRUST_PROXY=' "$ENV_FILE"; then
  printf '\nTRUST_PROXY=true\n' >> "$ENV_FILE"
  echo "TRUST_PROXY=true ditambahkan ke .env"
fi
if [[ -n "$DOMAIN" ]]; then
  if grep -q '^PUBLIC_URL=' "$ENV_FILE"; then
    if ! grep -q "^PUBLIC_URL=https://$DOMAIN/*$" "$ENV_FILE"; then
      echo "Peringatan: PUBLIC_URL di .env bukan https://$DOMAIN." >&2
      echo "Tautan /qr/... di webhook bisa salah. Ubah manual bila perlu." >&2
    fi
  else
    printf '\nPUBLIC_URL=https://%s\n' "$DOMAIN" >> "$ENV_FILE"
    echo "PUBLIC_URL=https://$DOMAIN ditambahkan ke .env"
  fi
fi
chmod 600 "$ENV_FILE"
mkdir -p "$APP_DIR/data"
chown "$APP_USER:$APP_USER" "$APP_DIR/data"

echo "[4/7] Dependensi aplikasi"
cd "$APP_DIR"
sudo -u "$APP_USER" npm install --omit=dev --no-audit --no-fund

echo "[5/7] Layanan systemd"
install -m 644 "$APP_DIR/deploy/ubuntu24/aoki-market.service" /etc/systemd/system/aoki-market.service
systemctl daemon-reload
systemctl enable aoki-market
systemctl restart aoki-market
sleep 2
if curl -fsS --max-time 5 http://127.0.0.1:8080/api/qris/config >/dev/null; then
  echo "AOKI aktif di 127.0.0.1:8080"
else
  echo "AOKI belum merespons. Cek: journalctl -u aoki-market -n 50 --no-pager" >&2
fi

echo "[6/7] Nginx"
install -m 644 "$APP_DIR/deploy/ubuntu24/nginx.conf" /etc/nginx/sites-available/aoki-market
if [[ -n "$DOMAIN" ]]; then
  sed -i "s/qris\.example\.com/$DOMAIN/g" /etc/nginx/sites-available/aoki-market
fi
ln -sf /etc/nginx/sites-available/aoki-market /etc/nginx/sites-enabled/aoki-market
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "[7/7] Firewall"
ufw allow OpenSSH
ufw allow "Nginx Full"
ufw --force enable

if [[ -n "$DOMAIN" ]]; then
  echo "Meminta sertifikat HTTPS untuk $DOMAIN (butuh DNS sudah mengarah ke VPS ini)."
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || {
    echo "certbot gagal. Periksa DNS lalu jalankan: sudo certbot --nginx -d $DOMAIN"
  }
else
  echo "Tanpa domain: server hanya diakses lewat IP (HTTP). Untuk produksi gunakan domain + HTTPS."
fi

echo
echo "Selesai."
echo "Status : systemctl status aoki-market"
echo "Log    : journalctl -u aoki-market -f"
echo "Cek    : curl -s http://127.0.0.1:8080/api/qris/config"
