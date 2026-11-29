# AOKI Market

> Toko digital minimalis untuk menjual produk digital, akun, lisensi, dan layanan dengan pembayaran QRIS atau saldo internal.

<div align="center">
  <img src="assets/logo/logo.svg" alt="AOKI Market" width="180" />
  <p><strong>Bayar, langsung terima.</strong></p>
  <p>
    <a href="#fitur">Fitur</a> ·
    <a href="#instalasi-lokal">Instalasi</a> ·
    <a href="#qris-dinamis">QRIS</a> ·
    <a href="#deploy-ke-vps">Deploy VPS</a>
  </p>
</div>

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)
![QRIS](https://img.shields.io/badge/payment-QRIS-black)
![Status](https://img.shields.io/badge/status-self--hosted-success)

---

## Tentang proyek

AOKI Market adalah storefront ringan berbasis HTML, CSS, JavaScript, dan Node.js tanpa framework frontend. Proyek ini dirancang agar mudah dijalankan di komputer lokal maupun VPS Ubuntu 24.04.

Pembeli dapat:

1. Melihat produk.
2. Memasukkan produk ke keranjang.
3. Checkout menggunakan QRIS atau saldo.
4. Membuat akun.
5. Mengisi saldo melalui QRIS.
6. Melihat riwayat pesanan dan saldo.

Pemilik toko dapat:

- Mengubah produk dari satu file data.
- Menggunakan QRIS statis milik sendiri untuk membuat QRIS dinamis.
- Mendeteksi pembayaran dari notifikasi aplikasi merchant.
- Mengirim webhook pembayaran.
- Mengirim notifikasi ke Discord.
- Menjalankan seluruh sistem di VPS sendiri.

---

## Screenshot

### Beranda

![Beranda AOKI Market](docs/screenshots/home.png)

### Halaman masuk

![Halaman masuk AOKI Market](docs/screenshots/signin.png)

### Checkout kosong

![Checkout kosong AOKI Market](docs/screenshots/checkout.png)

### Checkout dengan QRIS

![Checkout QRIS AOKI Market](docs/screenshots/checkout-qris.png)

> Screenshot di folder `docs/screenshots/` dibuat dari storefront lokal. Ganti dengan screenshot produk asli setelah data contoh di `data/products.js` diganti.

---

## Fitur

### Storefront

- Desain responsif hitam-putih dengan tema terang/gelap.
- Bahasa Indonesia dan Inggris.
- Katalog dengan kategori, pencarian, filter, stok, varian, dan harga bertingkat.
- Keranjang berbasis browser.
- Checkout bertahap.
- Riwayat pesanan dan unduh detail pesanan `.txt`.
- Halaman produk, FAQ, kontak, syarat, refund, dan privasi.

### Akun dan saldo

- Register, login, logout, dan session cookie httpOnly.
- Password di-hash menggunakan `scrypt`.
- Throttle login dan register.
- Saldo disimpan server-side.
- Isi saldo melalui QRIS.
- Pembayaran pesanan menggunakan saldo.
- Riwayat mutasi saldo.
- Pemisahan akun dan transaksi berdasarkan user ID.

### QRIS

- QRIS statis → QRIS dinamis.
- Kode unik otomatis 1–99.
- CRC16-CCITT dihitung ulang.
- Status transaksi `pending`, `paid`, `expired`, dan `cancelled`.
- Deteksi pembayaran dari teks notifikasi atau field nominal.
- Konfirmasi pembayaran manual dari admin.
- Webhook HMAC SHA-256.
- Notifikasi Discord.
- Generator QR SVG dan PNG.
- Idempotency key untuk mencegah transaksi ganda.
- Mode review untuk nominal yang belum diverifikasi.

### Deployment

- Node.js standalone.
- Nginx reverse proxy.
- systemd service.
- UFW firewall.
- HTTPS Certbot.
- Cocok untuk Ubuntu 24.04.
- Dapat berjalan sepenuhnya di VPS.

---

## Struktur folder

```text
storefront/
├── assets/                 # Logo, favicon, dan Open Graph image
├── css/                    # Style global, komponen, dan halaman
├── data/
│   ├── products.js         # Produk, kategori, statistik, kontak
│   └── strings.js          # Teks ID/EN
├── deploy/
│   └── ubuntu24/
│       ├── install.sh      # Installer VPS
│       ├── nginx.conf      # Reverse proxy Nginx
│       └── aoki-market.service
├── docs/
│   └── screenshots/        # Screenshot untuk README
├── info/                   # Terms, refund, privacy, contact
├── js/
│   ├── auth.js             # Login dan akun
│   ├── cart.js             # Keranjang dan pesanan lokal
│   ├── checkout.js         # Checkout, saldo, dan QRIS
│   ├── i18n.js             # Bahasa
│   ├── main.js             # Layout dan UI utama
│   └── qris.js             # Widget QRIS browser
├── qris/
│   ├── index.js            # Modul QRIS utama
│   ├── README.md           # Dokumentasi modul QRIS
│   ├── contoh.js           # Contoh pemakaian mandiri
│   ├── package.json
│   └── .env.example
├── admin-qris.html         # Panel admin transaksi QRIS
├── checkout.html
├── index.html
├── produk.html
├── saldo.html
├── signin.html
├── server.js               # HTTP server dan API
├── package.json
└── .env.example
```

---

## Teknologi

- HTML5.
- CSS3.
- JavaScript browser tanpa framework.
- Node.js built-in `http`, `fs`, `crypto`, dan `path`.
- [`qrcode`](https://www.npmjs.com/package/qrcode) untuk generator QR.
- JSON file sebagai penyimpanan lokal default.
- Nginx + systemd untuk deployment VPS.

---

## Instalasi lokal

### 1. Masuk ke folder storefront

```bash
cd storefront
```

### 2. Install dependency

```bash
npm install
```

### 3. Buat `.env`

Linux/macOS:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit file `.env`:

```env
PORT=8080
HOST=0.0.0.0

QRIS_STATIC=isi_dengan_string_qris_statis_milik_sendiri
QRIS_EXPIRE_SECONDS=900
QRIS_UNIQUE_MAX=99
QRIS_SIMULATE=true

ADMIN_KEY=ganti_dengan_kunci_admin
INGEST_KEY=ganti_dengan_kunci_ingest

PUBLIC_URL=http://localhost:8080
QRIS_API_KEY=ganti_dengan_kunci_api
QRIS_WEBHOOK_SECRET=ganti_dengan_secret_webhook
DISCORD_WEBHOOK_URL=
```

### 4. Jalankan server

```bash
npm start
```

Buka:

```text
http://localhost:8080
```

Jika HP berada di jaringan yang sama, gunakan alamat LAN yang dicetak di terminal, misalnya:

```text
http://192.168.1.10:8080
```

---

## Mengubah produk

Edit file:

```text
data/products.js
```

Contoh produk:

```js
{
  slug: "akun-premium-30-hari",
  name: "Akun Premium 30 Hari",
  category: "akun",
  desc: {
    id: "Akses premium selama 30 hari.",
    en: "Premium access for 30 days.",
  },
  unit: { id: "per akun", en: "per account" },
  price: 25000,
  oldPrice: null,
  stock: 15,
  variants: [
    { id: "30d", label: { id: "30 hari", en: "30 days" }, price: 25000 },
  ],
  sample: false,
}
```

Hapus atau ganti produk yang memiliki:

```js
sample: true
```

Kontak toko juga berada di file yang sama:

```js
window.STORE_CONTACT = {
  email: "halo@example.com",
  discord: "https://discord.gg/komunitas",
  whatsapp: "628123456789",
}
```

---

## QRIS dinamis

Logic QRIS dipisahkan di:

```text
qris/index.js
```

Dokumentasi lengkap modul:

```text
qris/README.md
```

Modul tersebut menangani:

- Parsing TLV/EMVCo.
- Validasi QRIS dan CRC.
- QRIS statis menjadi QRIS dinamis.
- Tag nominal `54`.
- Tag inisiasi `01 = 12`.
- Kode unik.
- Transaksi dan status pembayaran.
- Ingest notifikasi.
- Webhook.
- Discord.
- Generator QR.

### Alur pembayaran

```text
Pembeli memilih produk
        ↓
Server membuat transaksi QRIS
        ↓
QR dinamis ditampilkan
        ↓
Pembeli membayar melalui aplikasi QRIS
        ↓
HP menerima notifikasi merchant
        ↓
MacroDroid mengirim notifikasi ke /api/ingest
        ↓
Server mencocokkan nominal + kode unik
        ↓
Transaksi menjadi paid
        ↓
Webhook dan Discord dikirim
```

### Mode simulasi

Untuk pengembangan:

```env
QRIS_SIMULATE=true
```

Untuk produksi:

```env
QRIS_SIMULATE=false
```

> Jangan menjalankan produksi dengan simulasi aktif. Pengguna dapat menandai transaksi lunas tanpa membayar.

---

## Deteksi notifikasi Android

Endpoint:

```text
POST /api/ingest?key=INGEST_KEY
```

Contoh body:

```json
{
  "app_name": "GoPay Merchant",
  "title": "Pembayaran diterima",
  "text": "Kamu menerima pembayaran Rp10.071",
  "timestamp_ms": 1760000000000
}
```

Jika aplikasi penerus notifikasi dapat mengirim nominal terpisah, gunakan:

```json
{
  "app_name": "GoPay Merchant",
  "title": "Pembayaran diterima",
  "text": "Pembayaran masuk",
  "amount": 10071,
  "timestamp_ms": 1760000000000
}
```

Header alternatif:

```http
x-api-key: INGEST_KEY
```

Nominal akan dicocokkan dengan jumlah tagihan termasuk kode unik.

### Mode review

Untuk menahan nominal yang belum diverifikasi:

```env
APPROVED_AMOUNTS=10071,25001
```

Nominal lain tidak langsung menjadi `paid`, melainkan diberi tanda `review` dan harus dikonfirmasi melalui panel admin.

---

## API utama

### QRIS storefront

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/qris/config` | Status konfigurasi QRIS |
| `POST` | `/api/qris/create` | Membuat tagihan QRIS |
| `GET` | `/api/qris/:token` | Status dan QR transaksi |
| `POST` | `/api/qris/:token/simulate-paid` | Simulasi pembayaran |
| `POST` | `/api/ingest` | Menerima notifikasi merchant |
| `GET` | `/api/admin/transactions` | Daftar transaksi admin |
| `POST` | `/api/admin/transactions/:token/paid` | Konfirmasi lunas manual |
| `POST` | `/api/admin/transactions/:token/cancel` | Membatalkan transaksi |

### Akun dan saldo

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Membuat akun |
| `POST` | `/api/auth/login` | Masuk |
| `POST` | `/api/auth/logout` | Keluar |
| `GET` | `/api/auth/me` | Akun aktif |
| `GET` | `/api/wallet` | Saldo dan riwayat |
| `POST` | `/api/wallet/topup` | Membuat tagihan isi saldo |
| `POST` | `/api/wallet/pay` | Membayar menggunakan saldo |

### API kompatibel gateway lokal

API berikut tersedia untuk kompatibilitas client tertentu:

```text
GET  /v1/account
POST /v1/transaction
POST /v1/qris/create
POST /v1/payment/check
POST /v1/ingest
GET  /qr/:token
GET  /transactions
GET  /transactions/all
GET  /token-status
GET  /api/health
GET  /api/ready
```

API gateway menggunakan `QRIS_API_KEY`.

---

## Webhook

Jika transaksi lunas, server mengirim:

```http
POST <callback_url>
Content-Type: application/json
x-karuhun-event: payment.success
x-karuhun-delivery: <uuid>
x-karuhun-signature: sha256=<HMAC_SHA256>
```

Body berisi:

```json
{
  "event": "payment.success",
  "data": {
    "token": "...",
    "amount": 10071,
    "status": "paid",
    "transaction": {
      "transactionId": "AOKI-...",
      "issuer": "GoPay Merchant"
    }
  }
}
```

Verifikasi menggunakan raw request body dan `QRIS_WEBHOOK_SECRET`.

---

## Deploy ke VPS Ubuntu 24.04

Folder deployment:

```text
deploy/ubuntu24/
├── install.sh
├── nginx.conf
└── aoki-market.service
```

### 1. Upload aplikasi

```bash
sudo mkdir -p /opt/aoki
sudo cp -r storefront /opt/aoki/storefront
```

### 2. Isi konfigurasi

```bash
sudo nano /opt/aoki/storefront/.env
```

Gunakan konfigurasi produksi:

```env
HOST=127.0.0.1
PORT=8080
QRIS_SIMULATE=false
TRUST_PROXY=true
PUBLIC_URL=https://qris.domainanda.com
```

### 3. Arahkan DNS

Buat record DNS:

```text
qris.domainanda.com  A  IP_VPS
```

### 4. Jalankan installer

```bash
sudo bash /opt/aoki/storefront/deploy/ubuntu24/install.sh qris.domainanda.com
```

Installer memasang:

- Node.js.
- Nginx.
- Certbot.
- UFW.
- systemd service.
- User Linux `aoki`.
- HTTPS.

### 5. Periksa service

```bash
sudo systemctl status aoki-market
sudo journalctl -u aoki-market -f
```

### 6. URL MacroDroid

```text
https://qris.domainanda.com/api/ingest?key=INGEST_KEY
```

Jangan membuka port `8080` ke internet. Port publik yang digunakan adalah `80/443` melalui Nginx.

---

## Penyimpanan data

Server lokal menggunakan:

```text
data/qris-transactions.json
```

File tersebut berisi:

- transaksi QRIS;
- notifikasi masuk;
- user;
- session;
- ledger saldo.

Untuk proyek kecil, JSON cukup digunakan. Untuk trafik tinggi, pindahkan adapter persistensi ke SQLite atau database server.

---

## Keamanan sebelum produksi

- Set `QRIS_SIMULATE=false`.
- Ganti semua API key dan secret.
- Jangan commit `.env`.
- Jangan commit `data/qris-transactions.json`.
- Gunakan HTTPS.
- Jangan membuka port `8080` secara publik.
- Gunakan `TRUST_PROXY=true` hanya ketika benar-benar berada di belakang reverse proxy yang Anda kontrol.
- Batasi endpoint ingest jika memungkinkan.
- Jangan menyimpan password, OTP, cookie, atau token aplikasi merchant di repository.
- Verifikasi pembayaran manual bila format notifikasi belum dipastikan.
- Jangan menggunakan QRIS milik orang lain.

---

## Batasan

- Deteksi otomatis bergantung pada notifikasi dari HP.
- HP harus tetap menyala dan memiliki koneksi internet.
- Sistem tidak membaca mutasi merchant secara langsung.
- Format notifikasi aplikasi merchant dapat berbeda-beda.
- Pengiriman produk masih berupa simulasi file `.txt` dan Discord DM pada storefront ini.
- Harga dan isi pesanan masih berasal dari data frontend; validasi katalog server-side perlu ditambahkan untuk toko produksi berskala besar.
- QRIS, GoPay, dan provider pembayaran adalah merek dagang masing-masing pemilik.

---

## Lisensi

Tambahkan file `LICENSE` sesuai kebutuhan repository Anda. Lisensi MIT dapat digunakan untuk proyek open-source ini.

---

## Disclaimer

Proyek ini adalah software self-hosted untuk QRIS milik sendiri. Proyek ini bukan layanan payment gateway resmi dan tidak menjamin ketersediaan, keakuratan, atau kompatibilitas API internal provider pembayaran. Pastikan penggunaan sesuai syarat provider, peraturan yang berlaku, serta kebutuhan keamanan toko Anda.
