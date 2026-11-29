# AOKI Market

> Storefront digital dengan pembayaran **QRIS dinamis** dan **saldo internal**, berjalan mandiri di PC atau VPS sendiri.

<div align="center">
  <a href="storefront/">
    <img src="storefront/assets/logo/logo.svg" alt="AOKI Market" width="180" />
  </a>
  <p><strong>Bayar, langsung terima.</strong></p>
  <p>
    <a href="storefront/README.md">Dokumentasi storefront</a> ·
    <a href="storefront/qris/README.md">Modul QRIS</a> ·
    <a href="storefront/deploy/ubuntu24/install.sh">Installer VPS</a>
  </p>
</div>

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![QRIS](https://img.shields.io/badge/payment-QRIS-black)
![Self hosted](https://img.shields.io/badge/status-self--hosted-success)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Ringkasan

AOKI Market adalah toko digital ringan untuk menjual produk digital, akun, lisensi, dan layanan. Seluruh aplikasi berjalan di satu server Node.js tanpa framework frontend dan tanpa ketergantungan payment gateway pihak ketiga.

- Pembeli dapat melihat katalog, checkout, membuat akun, mengisi saldo, dan membayar dengan QRIS atau saldo.
- Pemilik toko dapat memakai QRIS statis milik sendiri, membuat QR dinamis per pesanan, dan mendeteksi pembayaran yang masuk.
- Pembayaran terdeteksi dari notifikasi aplikasi merchant di HP, konfirmasi manual admin, atau simulasi saat pengembangan.

## Screenshot

| Beranda | Checkout QRIS |
| --- | --- |
| ![Beranda](storefront/docs/screenshots/home.png) | ![Checkout QRIS](storefront/docs/screenshots/checkout-qris.png) |

| Masuk | Checkout |
| --- | --- |
| ![Masuk](storefront/docs/screenshots/signin.png) | ![Checkout](storefront/docs/screenshots/checkout.png) |

## Fitur utama

- Katalog produk dengan kategori, pencarian, filter, stok, varian, dan harga bertingkat.
- Keranjang, checkout bertahap, riwayat pesanan, dan unduh detail pesanan.
- Akun pengguna dengan password `scrypt`, session cookie httpOnly, dan throttle login.
- Saldo server-side: isi saldo lewat QRIS, bayar pesanan dengan saldo, riwayat mutasi.
- QRIS statis → dinamis dengan nominal, kode unik 1–99, dan CRC16 yang dihitung ulang.
- Deteksi pembayaran dari notifikasi Android (MacroDroid/Tasker) melalui `POST /api/ingest`.
- Konfirmasi manual, mode review nominal, dan mode simulasi.
- Webhook `payment.success` bertanda tangan HMAC SHA-256.
- Notifikasi Discord untuk setiap pembayaran lunas.
- Panel admin transaksi, API kompatibel gateway lokal, dan health check.
- Deployment Ubuntu 24.04: systemd, Nginx, UFW, dan HTTPS Certbot.

## Struktur repository

```text
.
├── storefront/                  # Aplikasi toko (utama)
│   ├── index.html
│   ├── produk.html
│   ├── checkout.html
│   ├── saldo.html
│   ├── signin.html
│   ├── admin-qris.html
│   ├── server.js                # HTTP server + API akun, saldo, admin
│   ├── qris/                    # Modul QRIS (dokumentasi terpisah)
│   │   ├── index.js
│   │   ├── contoh.js
│   │   ├── README.md
│   │   └── package.json
│   ├── deploy/ubuntu24/         # Installer VPS
│   └── docs/screenshots/        # Screenshot README
├── apps/                        # Starter API + web (opsional)
├── packages/                    # Paket bersama monorepo
└── README.md
```

## Menjalankan storefront

```bash
cd storefront
npm install
cp .env.example .env    # Windows: Copy-Item .env.example .env
npm start               # http://localhost:8080
```

Isi `.env` minimal:

```env
QRIS_STATIC=string_qris_statis_milik_sendiri
ADMIN_KEY=kunci_admin
INGEST_KEY=kunci_ingest
QRIS_SIMULATE=true
```

Panduan lengkap, konfigurasi, API, dan cara deploy ada di:

- [`storefront/README.md`](storefront/README.md) — storefront, akun, saldo, VPS.
- [`storefront/qris/README.md`](storefront/qris/README.md) — modul QRIS dan pemakaian mandiri.

## Deploy ke VPS Ubuntu 24.04

```bash
sudo mkdir -p /opt/aoki
sudo cp -r storefront /opt/aoki/storefront
sudo nano /opt/aoki/storefront/.env
sudo bash /opt/aoki/storefront/deploy/ubuntu24/install.sh qris.domainanda.com
```

Installer menyiapkan Node.js, user sistem `aoki`, systemd, Nginx, UFW, dan sertifikat HTTPS. Port `8080` hanya dibuka untuk `127.0.0.1`; akses publik melalui Nginx.

## Keamanan

- `QRIS_SIMULATE=false` sebelum toko dibuka.
- Ganti seluruh API key dan secret di `.env`.
- Jangan commit `.env`, `data/qris-transactions.json`, atau kredensial merchant.
- Gunakan HTTPS dan jangan membuka port aplikasi langsung ke internet.
- Proyek ini bukan payment gateway resmi. Gunakan hanya dengan QRIS milik sendiri.

Laporkan masalah keamanan sesuai [SECURITY.md](SECURITY.md).

## Monorepo starter (opsional)

Folder `apps/`, `packages/`, `scripts/`, dan konfigurasi Turborepo berasal dari starter fullstack NestJS + React. Bagian ini tidak dipakai oleh storefront dan hanya relevan jika Anda mengembangkan panel admin berbasis React.

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres redis mailpit minio
pnpm --filter @workspace/api exec prisma migrate deploy
pnpm --filter @workspace/api db:seed
pnpm --filter @workspace/api start:dev
pnpm --filter web dev
```

Detail arsitektur dan aturan pengembangan ada di [AGENTS.md](AGENTS.md).

## Lisensi

[MIT](LICENSE)
