/*
 * AOKI Market — data produk.
 * Pemilik cukup mengubah file ini. Tidak perlu menyentuh kode tampilan.
 *
 * Kolom:
 *   slug      : id unik di URL (huruf kecil, tanda minus)
 *   name      : nama produk
 *   category  : id kategori (lihat CATEGORIES)
 *   desc      : deskripsi satu kalimat { id, en }
 *   unit      : satuan harga { id, en }
 *   price     : harga dasar per item (Rupiah)
 *   oldPrice  : harga sebelum diskon (opsional, null jika tidak diskon)
 *   stock     : jumlah stok nyata (null = tidak ditampilkan)
 *   tiers     : harga bertingkat [{ min, price }] berdasarkan jumlah (opsional)
 *   variants  : pilihan varian/durasi [{ id, label:{id,en}, price }] (opsional)
 *   sample    : true = produk CONTOH, hapus atau ganti dengan produk asli
 */

window.CATEGORIES = [
  { id: "legacy", label: { id: "Legacy", en: "Legacy" } },
  { id: "akun", label: { id: "Akun", en: "Accounts" } },
  { id: "lisensi", label: { id: "Lisensi", en: "Licenses" } },
  { id: "segera", label: { id: "Segera hadir", en: "Coming soon" }, soon: true },
]

window.PRODUCTS = [
  {
    slug: "contoh-legacy-a",
    name: "CONTOH Legacy A",
    category: "legacy",
    desc: {
      id: "Produk contoh. Ganti dengan produk legacy asli Anda.",
      en: "Sample product. Replace with your real legacy product.",
    },
    unit: { id: "per item", en: "per item" },
    price: 7000,
    oldPrice: null,
    stock: 120,
    tiers: [
      { min: 10, price: 6500 },
      { min: 15, price: 6000 },
      { min: 30, price: 5500 },
    ],
    sample: true,
  },
  {
    slug: "contoh-legacy-b",
    name: "CONTOH Legacy B",
    category: "legacy",
    desc: {
      id: "Produk contoh dengan harga diskon.",
      en: "Sample product with a discounted price.",
    },
    unit: { id: "per item", en: "per item" },
    price: 9000,
    oldPrice: 12000,
    stock: 40,
    tiers: [
      { min: 10, price: 8500 },
      { min: 30, price: 8000 },
    ],
    sample: true,
  },
  {
    slug: "contoh-akun-premium",
    name: "CONTOH Akun Premium",
    category: "akun",
    desc: {
      id: "Produk contoh dengan pilihan durasi.",
      en: "Sample product with duration options.",
    },
    unit: { id: "per akun", en: "per account" },
    price: 25000,
    oldPrice: null,
    stock: 15,
    variants: [
      { id: "30d", label: { id: "30 hari", en: "30 days" }, price: 25000 },
      { id: "90d", label: { id: "90 hari", en: "90 days" }, price: 65000 },
      { id: "365d", label: { id: "1 tahun", en: "1 year" }, price: 220000 },
    ],
    sample: true,
  },
  {
    slug: "contoh-lisensi",
    name: "CONTOH Lisensi",
    category: "lisensi",
    desc: {
      id: "Produk contoh tanpa harga bertingkat.",
      en: "Sample product without tiered pricing.",
    },
    unit: { id: "per kunci", en: "per key" },
    price: 50000,
    oldPrice: null,
    stock: 0,
    sample: true,
  },
]

/*
 * Statistik toko. Isi dengan angka NYATA dari sistem pesanan.
 * Biarkan null agar bagian statistik disembunyikan (tidak ada angka karangan).
 */
window.STORE_STATS = { orders: null, buyers: null, items: null }

/* Kontak resmi. Kosongkan ("") jika belum ada; tombolnya disembunyikan. */
window.STORE_CONTACT = {
  email: "", // TODO pemilik: mis. "halo@aokimarket.id"
  discord: "", // TODO pemilik: link undangan Discord
  whatsapp: "", // TODO pemilik: nomor format 628xxxxxxxxxx
}

/* Fee QRIS (persen). Saldo toko tanpa fee. */
window.QRIS_FEE = 0.7
