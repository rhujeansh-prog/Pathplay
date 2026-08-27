# 🐰 Bunny Burrow Rush

Game browser (HTML5 Canvas + vanilla JavaScript, tanpa dependency apa pun)
terinspirasi dari mekanik klasik **Zuma** — tapi kali ini kamu mengarahkan
seekor **kelinci** yang duduk di tengah liang berbentuk spiral. Barisan
**makanan** (dan beberapa **barang random**/sampah) merayap di sepanjang
jalur spiral menuju liang di tengah. Tugasmu: tembakkan makanan dari kelinci
untuk mencocokkan **3 makanan sejenis berurutan** dan meledakkannya sebelum
barisan itu sampai ke liang.

## 🎮 Cara main

- Gerakkan **mouse** (atau **jari** di layar sentuh) untuk membidik arah.
- **Klik / tap** atau tekan **Space** untuk menembakkan makanan yang sedang
  dimuat kelinci.
- Cocokkan **3 atau lebih** makanan dengan jenis yang sama secara berurutan
  di sepanjang jalur untuk membuatnya meledak dan mendapat skor.
- Item "barang random" (🪨 batu, 🗑️ sampah, 🦴 tulang) **tidak bisa dicocokkan**
  — item ini murni penghalang yang memutus rangkaian makanan.
- Permainan berakhir jika barisan paling depan mencapai liang di tengah.
- Kecepatan barisan meningkat perlahan seiring waktu, jadi semakin lama
  bertahan, semakin menantang.

## 🏆 Skor & papan skor

- Skor bertambah tiap kali kamu mencocokkan makanan (dengan bonus combo bila
  beberapa ledakan terjadi berantai dari satu tembakan).
- Skor tertinggi (rekor pribadi) dan papan skor (10 skor teratas) disimpan
  di `localStorage` browser kamu — jadi tetap ada walau kamu menutup tab
  (tapi khusus untuk browser & perangkat yang sama).

## 📁 Struktur proyek

```
bunny-zuma-game/
├── index.html   # markup & layar UI (start, game over, leaderboard)
├── style.css    # tema visual "kebun & liang kelinci"
├── script.js    # seluruh logika game (jalur spiral, fisika rantai,
│                #   tembakan, pencocokan, skor, leaderboard)
└── README.md
```

Tidak ada proses build, tidak ada dependency eksternal selain font Google
Fonts (Baloo 2 & Nunito) yang di-load lewat CDN di `index.html`.

## 🚀 Menjalankan secara lokal

Cukup buka `index.html` langsung di browser, atau jalankan server statis
sederhana supaya font & path relatif berjalan mulus:

```bash
# opsi 1: Python
python3 -m http.server 8000

# opsi 2: Node (butuh paket 'serve')
npx serve .
```

Lalu buka `http://localhost:8000` di browser.

## 🌐 Deploy ke GitHub Pages

1. Push folder ini ke repository GitHub kamu.
2. Buka **Settings → Pages** di repo tersebut.
3. Pilih branch `main` (atau `master`) dan folder root `/`, lalu simpan.
4. Tunggu beberapa menit, game akan bisa diakses di
   `https://<username>.github.io/<nama-repo>/`.

## 🔧 Ide pengembangan lanjutan

- Tambahkan efek suara saat menembak & mencocokkan makanan.
- Tambahkan power-up (misal: bom yang membersihkan semua barang random).
- Simpan leaderboard secara online (misal lewat Firebase / Supabase) supaya
  bisa dibagi antar pemain, bukan hanya per-browser.
- Tambahkan level/tema kelinci dan jalur spiral yang berbeda-beda.

Selamat bermain! 🥕🐰
