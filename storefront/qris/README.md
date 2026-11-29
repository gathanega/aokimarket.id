# QRIS Dinamis Mandiri

Modul Node.js tanpa framework untuk mengubah **QRIS statis** milik sendiri menjadi **QRIS dinamis** (nominal otomatis + kode unik), mencocokkan pembayaran yang masuk, lalu menandai tagihan lunas.

Cocok untuk toko kecil yang hanya punya QRIS statis dari aplikasi merchant dan ingin pembayaran terdeteksi otomatis tanpa membayar gateway pihak ketiga.

> **Bukan gateway pembayaran resmi.** Proyek ini tidak terafiliasi dengan GoPay, QRIS, Bank Indonesia, atau provider mana pun. Gunakan hanya dengan QRIS milik sendiri.

---

## Fitur

- Parser TLV/EMVCo dan validasi CRC16.
- Konversi QRIS statis → dinamis (`tag 01 = 12`, `tag 54 = nominal`, CRC dihitung ulang).
- Kode unik otomatis `1..N` (default 99) supaya tiap tagihan punya nominal berbeda.
- Penyimpanan transaksi dengan status `pending`, `paid`, `expired`, `cancelled`.
- Idempotency key agar permintaan ulang tidak membuat transaksi ganda.
- Deteksi pembayaran dari teks notifikasi (`Rp10.071`, `IDR 10,071`, `sebesar 10.071`) atau dari field `amount`.
- Mode review: nominal yang belum diverifikasi bisa ditahan untuk dicek admin.
- Konfirmasi manual dan mode simulasi untuk pengujian.
- Webhook `payment.success` dengan tanda tangan HMAC SHA-256.
- Notifikasi Discord berbentuk embed.
- Generator QR PNG dan SVG.
- Bentuk respons kompatibel dengan API Karuhun/QBiz (`gatewayTx`, `paymentStatus`).
- Persistensi diserahkan ke pemanggil (JSON file, SQLite, Postgres, dsb).

---

## Cara kerja

```text
QRIS statis (milik sendiri)
        │
        │  toDynamic(amount + kode unik)
        ▼
QRIS dinamis  ──►  ditampilkan / diunduh pembeli
        │
        │  pembeli scan & bayar
        ▼
Notifikasi aplikasi merchant (GoPay Merchant, GoBiz, dll)
        │
        │  POST /api/ingest  { title, text, amount, timestamp_ms }
        ▼
ingest()  ──►  cocokkan nominal dengan transaksi pending
        │
        ├── cocok  ──►  markPaid()  ──►  webhook + Discord
        └── tidak  ──►  dicatat di notifications[]
```

Server **tidak** memanggil API payment gateway dan **tidak** menyimpan kredensial merchant. Sumber kebenaran pembayaran adalah notifikasi yang diteruskan dari HP atau konfirmasi manual admin.

---

## Kebutuhan

- Node.js 18 atau lebih baru (memakai `fetch` bawaan).
- Paket [`qrcode`](https://www.npmjs.com/package/qrcode).
- QRIS statis milik sendiri (string yang dimulai `000201` dan diakhiri 4 karakter CRC).
- Untuk deteksi otomatis: aplikasi penerus notifikasi di Android, misalnya MacroDroid atau Tasker.

---

## Instalasi

### Sebagai bagian dari repo ini

```bash
npm install
node contoh.js
```

### Sebagai modul terpisah

```bash
mkdir qris-dinamis && cd qris-dinamis
npm init -y
npm install qrcode
# salin index.js dan contoh.js ke folder ini
```

---

## Konfigurasi

Modul ini tidak membaca `.env` sendiri; semua opsi dikirim ke `createQrisService()`.
Contoh variabel yang biasa dipakai aplikasi pemanggil:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `QRIS_STATIC` | ya | String QRIS statis milik sendiri. |
| `QRIS_EXPIRE_SECONDS` | tidak | Umur tagihan, default `900`. |
| `QRIS_UNIQUE_MAX` | tidak | Kode unik `1..N`, default `99`, `0` = tanpa kode unik. |
| `QRIS_SIMULATE` | tidak | `true` menampilkan tombol simulasi. **Set `false` untuk produksi.** |
| `PUBLIC_URL` | tidak | Basis URL untuk `/qr/:token` dan webhook. |
| `QRIS_CALLBACK_URL` | tidak | URL penerima webhook `payment.success`. |
| `QRIS_WEBHOOK_SECRET` | tidak | Secret HMAC untuk header `x-karuhun-signature`. |
| `DISCORD_WEBHOOK_URL` | tidak | Webhook Discord untuk notifikasi pembayaran. |
| `APPROVED_AMOUNTS` | tidak | Daftar nominal terverifikasi, mis. `10071,25001`. |

---

## Pemakaian

### 1. Inisialisasi

```js
const { createQrisService, validateQris } = require("./qris")

const QRIS_STATIC = process.env.QRIS_STATIC

const error = validateQris(QRIS_STATIC)
if (error) throw new Error(error)

const qris = createQrisService({
  staticPayload: QRIS_STATIC,
  expireSeconds: 900,
  uniqueMax: 99,
  simulate: false,
  publicUrl: "https://toko.example.com",
  callbackUrl: "",
  webhookSecret: process.env.QRIS_WEBHOOK_SECRET || "",
  discordWebhook: process.env.DISCORD_WEBHOOK_URL || "",
  merchant: { name: "Nama Toko", city: "Surabaya" },
  getUsers: () => users,          // Map<id, user>, boleh kosong
  moveBalance: (user, delta, type, ref, note) => {}, // isi saldo (opsional)
  persist: () => simpanKeDisk(),  // dipanggil setiap ada perubahan
  approvedAmounts: [],            // kosong = semua nominal cocok langsung lunas
})
```

### 2. Membuat tagihan

```js
const tx = qris.createTx({
  amount: 10000,
  description: "Pesanan #123",
  orderId: "INV-123",
})

console.log(tx.amount)        // 10001 (10.000 + kode unik 1)
console.log(tx.unique_code)   // 1
console.log(tx.qris_string)   // QRIS dinamis siap ditampilkan
console.log(tx.expires_at)    // ISO timestamp
```

### 3. Menampilkan QR

```js
const svg = await qris.publicTx(tx)
res.type("html").send(svg.qr_svg)

// atau PNG
const png = await qris.qrisToPng(tx.token)
res.type("png").send(png)
```

### 4. Mencocokkan pembayaran

```js
const hasil = qris.ingest({
  app_name: "GoPay Merchant",
  notification_title: "Pembayaran diterima",
  notification_text: "Kamu menerima pembayaran Rp10.001",
  timestamp_ms: Date.now(),
})

// { matched: true, review: false, token: "...", amounts: [10001] }
```

### 5. Konfirmasi manual

```js
qris.markPaid(tx, {
  issuer: "Konfirmasi manual",
  time: new Date().toISOString(),
  source: "admin",
})
```

### 6. Menyimpan dan memuat ulang

```js
// simpan
fs.writeFileSync("qris.json", JSON.stringify(qris.snapshot(), null, 2))

// saat server start
qris.load(JSON.parse(fs.readFileSync("qris.json", "utf8")))
```

---

## Referensi fungsi

### Fungsi bantu

| Fungsi | Keterangan |
| --- | --- |
| `crc16(str)` | Hitung CRC16-CCITT (poly `0x1021`, init `0xFFFF`) sebagai 4 karakter hex. |
| `parseTLV(str)` | Ubah string EMVCo menjadi array `[tag, value]`. Melempar error bila format rusak. |
| `validateQris(str)` | Kembalikan pesan error, atau `null` bila QRIS valid. |
| `toDynamic(qris, amount)` | Ubah QRIS statis menjadi dinamis untuk nominal tertentu. |
| `merchantInfo(qris)` | Ambil `{ name, city }` dari `tag 59` dan `tag 60`. |
| `amountsIn(text)` | Ekstrak semua nominal dari teks notifikasi. |
| `createQrisService(options)` | Buat instance service. |

### Opsi `createQrisService`

| Opsi | Default | Keterangan |
| --- | --- | --- |
| `staticPayload` | — | String QRIS statis (wajib). |
| `expireSeconds` | `900` | Umur tagihan. |
| `uniqueMax` | `99` | Batas kode unik, `0` = tanpa kode unik. |
| `simulate` | `false` | Diteruskan ke `publicTx()` supaya UI bisa menampilkan tombol simulasi. |
| `publicUrl` | `""` | Dipakai untuk `payment_link` dan `qris_url`. |
| `callbackUrl` | `""` | Webhook default bila transaksi tidak punya `callbackUrl`. |
| `webhookSecret` | `""` | Bila diisi, body webhook ditandatangani HMAC SHA-256. |
| `discordWebhook` | `""` | URL webhook Discord. |
| `merchant` | `{ name, city }` | Ditampilkan di respons dan embed Discord. |
| `getUsers` | — | Fungsi yang mengembalikan `Map` user, untuk kredit saldo. |
| `moveBalance` | — | `(user, delta, type, ref, note)` dipanggil saat top-up lunas. |
| `persist` | — | Dipanggil setiap ada perubahan data. |
| `approvedAmounts` | `[]` | Bila diisi, nominal di luar daftar hanya diberi status review. |

### Method instance

| Method | Keterangan |
| --- | --- |
| `createTx(input)` | Buat tagihan. Input: `amount`, `description`, `orderId`, `kind`, `userId`, `credit`, `callbackUrl`, `products`, `idempotencyKey`. |
| `ingest(payload)` | Cocokkan notifikasi dengan tagihan pending. |
| `markPaid(tx, transaction)` | Tandai lunas, kredit saldo, kirim webhook dan Discord. |
| `expire(tx)` | Ubah status jadi `expired` bila sudah lewat waktu. |
| `pending()` | Daftar tagihan pending (yang sudah kedaluwarsa otomatis diubah). |
| `publicTx(tx)` | Data transaksi + `qr_svg`, `simulate`, `expires_in_seconds`. |
| `gatewayTx(tx)` | Bentuk respons ala gateway (untuk API). |
| `paymentStatus(tx)` | `{ success, paid, status, data, transaction? }`. |
| `mutation(tx)` | Data mutasi pembayaran (waktu WIB, nominal, issuer). |
| `findByIdempotency(key)` | Cari transaksi berdasarkan idempotency key. |
| `get(token)` | Ambil transaksi berdasarkan token. |
| `getPaid()` | Daftar transaksi lunas. |
| `snapshot()` | `{ transactions, notifications }` untuk disimpan. |
| `load(raw)` | Muat ulang data dari `snapshot()`. |
| `toDynamic(amount)` | Pintasan membuat QRIS dinamis. |
| `rawQr(token)` | String QRIS milik transaksi. |
| `qrisToPng(token)` | Buffer PNG QR. |

### Properti

| Properti | Keterangan |
| --- | --- |
| `qrisError` | `null` bila QRIS statis valid, atau pesan error. |
| `merchant` | `{ name, city }`. |
| `provider` | `{ provider: "gopay", label: "default", provider_selector: "gopay:default" }`. |
| `txs` | `Map<token, transaksi>`. |
| `notifications` | Riwayat notifikasi yang diterima. |

---

## Bentuk data transaksi

```json
{
  "token": "28299cbd009fa7e3303cc154e82521f1",
  "order_id": "INV-123",
  "kind": "order",
  "user_id": "",
  "credit": 0,
  "status": "pending",
  "description": "Pesanan #123",
  "requested_amount": 10000,
  "unique_code": 1,
  "amount": 10001,
  "qris_string": "00020101021226...6304ABCD",
  "merchant": { "name": "Nama Toko", "city": "Surabaya" },
  "created_at": "2026-01-01T10:00:00.000Z",
  "expires_at": "2026-01-01T10:15:00.000Z"
}
```

Setelah lunas ditambahkan `paid_at` dan `transaction`:

```json
{
  "status": "paid",
  "paid_at": "2026-01-01T10:03:00.000Z",
  "transaction": {
    "transactionId": "AOKI-MX19OCP8",
    "amount": 10001,
    "issuer": "GoPay Merchant",
    "time": "2026-01-01T17:03:00.000Z",
    "source": "ingest"
  }
}
```

---

## Webhook

Saat transaksi lunas, modul mengirim:

```http
POST <callback_url>
Content-Type: application/json
x-karuhun-event: payment.success
x-karuhun-delivery: <uuid>
x-karuhun-signature: sha256=<hex>
```

Body:

```json
{
  "event": "payment.success",
  "data": {
    "id": "token",
    "amount": 10001,
    "status": "paid",
    "qris_string": "000201...",
    "transaction": { "transactionId": "...", "issuer": "..." }
  }
}
```

Verifikasi tanda tangan:

```js
const expected = "sha256=" + crypto
  .createHmac("sha256", process.env.QRIS_WEBHOOK_SECRET)
  .update(rawBody)
  .digest("hex")

if (expected !== req.headers["x-karuhun-signature"]) return res.sendStatus(401)
```

Selalu bandingkan dengan **raw body**, bukan hasil `JSON.parse` yang sudah di-serialize ulang.

---

## Deteksi dari notifikasi HP

Contoh body untuk MacroDroid:

```json
{
  "app_name": "GoPay Merchant",
  "title": "[notification_title]",
  "text": "[notification]",
  "amount": "[notification_amount]",
  "timestamp_ms": "[timestamp]"
}
```

`amount` opsional. Bila tersedia, nilainya dipakai langsung tanpa parsing teks, sehingga lebih akurat. Bila tidak ada, modul membaca nominal dari `title` + `text`.

Contoh teks yang dikenali:

```text
Kamu menerima pembayaran Rp10.001
Pembayaran sebesar 25.001 berhasil
IDR 10,071 diterima
total: 5001
```

Aturan pencocokan:

1. Hanya tagihan `pending` yang dipertimbangkan.
2. Nominal harus sama persis (kode unik membuat nominal unik).
3. Waktu notifikasi harus setelah tagihan dibuat, dengan toleransi 10 menit untuk jam HP yang tidak sinkron.
4. Notifikasi yang waktunya terlalu jauh di masa depan ditolak.
5. Bila `approvedAmounts` diisi dan nominal tidak ada di daftar, transaksi hanya ditandai `review` dan menunggu admin.

---

## Keamanan

- **Jangan commit** `.env`, file database transaksi, atau data pengguna. Repo ini sudah menyertakan `.gitignore`.
- Ganti semua key default sebelum dipakai.
- `QRIS_SIMULATE=false` di produksi. Selama `true`, siapa pun bisa menandai tagihan lunas tanpa membayar.
- Jangan membuka port aplikasi langsung ke internet. Gunakan reverse proxy HTTPS (Nginx, Caddy, Cloudflare Tunnel).
- Batasi akses endpoint ingest dengan API key dan, bila perlu, allowlist IP.
- Simpan `QRIS_STATIC` sebagai rahasia milik merchant; jangan tampilkan di repo publik.
- Modul ini tidak menyimpan password, OTP, atau token aplikasi merchant.

---

## Batasan

- Deteksi bergantung pada notifikasi. Bila notifikasi tidak diteruskan (HP mati, izin dicabut, internet putus), pembayaran tidak terdeteksi otomatis dan harus dikonfirmasi manual.
- Tidak ada pengecekan mutasi real-time dari provider; saldo merchant tidak dibaca langsung.
- Kode unik membatasi jumlah tagihan pending dengan nominal dasar yang sama (default 99).
- Nominal harus bilangan bulat rupiah.
- Tidak menangani refund otomatis.
- QRIS statis harus benar-benar milik sendiri dan masih aktif.

---

## Pengujian cepat

```bash
node -e "
const { validateQris, toDynamic, amountsIn } = require('./index')
const q = process.env.QRIS_STATIC
console.log('valid:', validateQris(q) === null)
console.log('nominal:', toDynamic(q, 10001).slice(-4))
console.log('deteksi:', amountsIn('Pembayaran Rp10.001 diterima'))
"
```

Hasil yang diharapkan:

```text
valid: true
nominal: <4 karakter CRC>
deteksi: [ 10001 ]
```

---

## Lisensi

Tambahkan file `LICENSE` sesuai keinginan Anda sebelum mempublikasikan repo. MIT direkomendasikan untuk proyek kecil seperti ini.
