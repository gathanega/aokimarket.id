// Contoh pemakaian modul QRIS tanpa HTTP server.
//
//   QRIS_STATIC="000201..." node contoh.js
//
// Di PowerShell:
//   $env:QRIS_STATIC="000201..."; node contoh.js

const { createQrisService, validateQris } = require("./index")

const staticPayload = String(process.env.QRIS_STATIC || "").trim()

if (!staticPayload) {
  console.error("QRIS_STATIC belum diisi. Jalankan: QRIS_STATIC=\"000201...\" node contoh.js")
  process.exit(1)
}

const error = validateQris(staticPayload)
if (error) {
  console.error("QRIS_STATIC tidak valid:", error)
  process.exit(1)
}

const qris = createQrisService({
  staticPayload,
  expireSeconds: 900,
  uniqueMax: 99,
  simulate: false,
  publicUrl: "http://localhost:8080",
  callbackUrl: "",
  webhookSecret: "",
  discordWebhook: "",
  merchant: { name: "Toko Contoh", city: "Surabaya" },
  getUsers: () => new Map(),
  moveBalance: () => {},
  persist: () => {},
  approvedAmounts: [],
})

// 1. Buat tagihan Rp10.000.
const tx = qris.createTx({
  amount: 10000,
  description: "Pesanan contoh",
  orderId: "INV-CONTOH-1",
})

console.log("token        :", tx.token)
console.log("nominal      :", tx.amount, "(kode unik", tx.unique_code + ")")
console.log("QRIS dinamis :", tx.qris_string.slice(0, 40) + "...")
console.log("kedaluwarsa  :", tx.expires_at)

// 2. Simulasi notifikasi pembayaran yang masuk.
const hasil = qris.ingest({
  app_name: "GoPay Merchant",
  notification_title: "Pembayaran diterima",
  notification_text: `Kamu menerima pembayaran Rp${tx.amount.toLocaleString("id-ID")}`,
  timestamp_ms: Date.now(),
})

console.log("notifikasi   :", hasil)

// 3. Tampilkan status akhir.
const status = qris.paymentStatus(tx)
console.log("status       :", status.status, "lunas:", status.paid)

// 4. Data siap disimpan.
console.log("snapshot     :", {
  transactions: qris.snapshot().transactions.length,
  notifications: qris.snapshot().notifications.length,
})
