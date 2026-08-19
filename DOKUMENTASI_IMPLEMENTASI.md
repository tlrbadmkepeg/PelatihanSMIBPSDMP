# Dokumentasi Implementasi
## E-Learning Awareness Sistem Manajemen Terintegrasi (SMI) BPSDMP

**Status: Versi Final — siap diuji coba dan direview oleh Tim SMI/FKAP** sebelum dipublikasikan
resmi kepada seluruh pegawai BPSDMP. Seluruh alur fungsional (onboarding, 10 modul dengan
penyelesaian bertahap, ujian akhir, sertifikat, unduh PDF) telah diuji end-to-end secara otomatis
dan lulus 23/23 skenario pengujian (lihat Bagian 8).

---

## 1. Isi Paket

```
index.html                  Halaman utama aplikasi (SPA — single page application)
styles.css                  Seluruh styling (identitas navy/putih/emas BPSDMP)
data.js                     Konten 10 modul + bank soal (120 soal terkurasi)
app.js                      Logika aplikasi: state, routing, modul, ujian, sertifikat, PDF
assets/
  sertifikat-depan.jpg      Halaman depan template sertifikat asli (dari lampiran project)
  sertifikat-belakang.jpg   Halaman belakang template sertifikat asli (dari lampiran project)
DOKUMENTASI_IMPLEMENTASI.md File ini
```

Aplikasi berjalan sepenuhnya di sisi klien (client-side), tanpa server/database eksternal,
dan **tanpa dependensi pustaka pihak ketiga** (termasuk generator PDF sertifikat dibangun
sendiri agar tetap berfungsi pada jaringan internal yang memblokir CDN eksternal).

## 2. Cara Menjalankan (Uji Coba Lokal)

Karena browser modern membatasi `fetch`/gambar saat file dibuka langsung dari disk (`file://`),
jalankan melalui server lokal sederhana:

```bash
cd folder-hasil-unduhan
python3 -m http.server 8080
# lalu buka http://localhost:8080/index.html di browser
```

Atau gunakan ekstensi "Live Server" di VS Code, atau unggah seluruh folder ke hosting statis
(GitHub Pages, Netlify, atau server web internal BPSDMP/Kemendag).

## 3. Arsitektur & Alur Data

- **Konten** (`data.js`): 10 modul terintegrasi dan bank soal 120 pertanyaan disimpan sebagai
  data JavaScript statis, bersumber dari keempat bahan induk yang dilampirkan (ISO 9001:2015,
  ISO 37001:2025, ISO 21001:2025, dan Integrasi 3 ISO SMI BPSDMP).
- **Routing**: hash-based router sederhana (`#/dashboard`, `#/modul/3`, `#/ujian`, `#/hasil`,
  `#/sertifikat`) tanpa framework, agar mudah dipelihara oleh tim internal. Sebelum peserta mengisi
  nama, router menampilkan halaman Petunjuk Penggunaan (`renderInstructions`) lalu form nama
  (`renderNameForm`).
- **Penyelesaian modul (ketat, per-bagian)**: setiap modul menyimpan `tabsCompleted` — sebuah objek
  boolean untuk keenam bagian (`materi`, `infografis`, `benarkeliru`, `skenario`, `kc`, `rangkuman`).
  Status modul hanya berubah menjadi `"selesai"` (fungsi `evaluateModuleCompletion`) ketika **keenam**
  bagian bernilai `true`:
  - `materi`, `infografis`, `rangkuman` ditandai selesai begitu peserta membuka tab tersebut.
  - `benarkeliru` ditandai selesai setelah **seluruh** pernyataan Benar/Keliru pada modul dijawab
    (disimpan di `prog.tfAnswers`).
  - `skenario` ditandai selesai setelah peserta memilih salah satu opsi keputusan
    (`prog.scenarioAnswered` + `prog.scenarioChoice`).
  - `kc` ditandai selesai setelah **seluruh** soal Knowledge Check pada modul dijawab
    (`prog.kcAnswers`).
  Jawaban peserta pada ketiga bagian interaktif tetap tersimpan dan direstorasi (termasuk warna
  benar/salah dan status disabled) setiap kali peserta berpindah tab atau kembali ke modul tersebut.
- **Penyimpanan progres**: `localStorage` browser, per perangkat/browser. Lihat Bagian 6 untuk
  batasan penting ini dan rekomendasi untuk penggunaan produksi skala penuh.
- **Sertifikat**: dirender di atas gambar template asli (`assets/sertifikat-*.jpg`) menggunakan
  `<canvas>` — nama, tanggal, dan nomor sertifikat digambar ulang tepat di posisi placeholder
  pada template, dengan area placeholder ditutup terlebih dahulu (masking) agar tidak tumpang
  tindih dengan teks asli. Koordinat dikalibrasi piksel terhadap resolusi asli template (1316×924).
  Desain, logo, komposisi, dan tanda tangan pada template **tidak diubah sama sekali**.
- **Ekspor PDF**: dua kanvas (halaman depan & belakang) dikonversi ke JPEG lalu dibungkus
  langsung menjadi file PDF 2 halaman menggunakan pembangun PDF minimal buatan sendiri
  (`buildPdfFromJpegPages` di `app.js`) — **tidak bergantung pada pustaka eksternal seperti
  jsPDF**, sehingga tetap berfungsi meski jaringan BPSDMP memblokir akses CDN publik.

## 4. Ringkasan Fitur Sesuai Spesifikasi

| Area | Implementasi |
|---|---|
| Petunjuk penggunaan | Halaman "PETUNJUK PENGGUNAAN" tampil otomatis sebelum peserta baru mengisi nama, menjelaskan alur 6 langkah: Isi Nama → Pelajari 10 Modul → Selesaikan Aktivitas → Ujian Akhir → Dinyatakan Lulus → Unduh Sertifikat |
| Identitas peserta | Nama wajib diisi (otomatis huruf kapital), **peserta wajib mencentang persetujuan** bahwa nama tersebut akan dicetak pada sertifikat sebelum tombol "MULAI PEMBELAJARAN" aktif |
| 10 modul terintegrasi | Sesuai struktur pada template sertifikat: Pengantar SMI, Konteks (Kl.4), Kepemimpinan (Kl.5), Perencanaan (Kl.6), Dukungan (Kl.7), Operasional (Kl.8), Evaluasi Kinerja (Kl.9), Peningkatan (Kl.10), Integrasi 3 ISO, Budaya Mutu & Anti Penyuapan |
| **Penyelesaian modul (diperketat)** | Modul baru berstatus **SELESAI** setelah peserta **membuka/mengerjakan keenam bagian**: Materi → Infografis → Benar/Keliru (seluruh pernyataan dijawab) → Skenario (opsi dipilih) → Knowledge Check (seluruh soal dijawab) → Rangkuman. Membuka Materi + menjawab Knowledge Check saja **tidak lagi cukup** |
| Indikator per-bagian | Setiap tab modul menampilkan tanda centang (✓) setelah selesai, banner status "✓ selesai" / "○ belum selesai (x/y)" di setiap bagian, progress bar mini "x/6 bagian" pada kartu modul di dashboard dan header modul |
| Gating ujian akhir | Terkunci sampai seluruh 10 modul **benar-benar** berstatus SELESAI (keenam bagian, bukan sebagian) |
| Bank soal | 120 soal terkurasi (30 ISO 9001 + 30 ISO 37001 + 30 ISO 21001 + 30 Integrasi), setiap attempt mengambil 30 soal acak (8+8+8+6 proporsional) dengan urutan diacak |
| Penilaian | Nilai = (jumlah benar ÷ 30) × 100, kelulusan **minimal 23/30 benar** (23/30 = 76,67 ≥ 75; 22/30 = 73,33 < 75) — **tanpa pembulatan jumlah jawaban** |
| Hasil ujian gagal | Nilai, batas kelulusan, area/kategori materi yang perlu diperkuat, tombol **PELAJARI KEMBALI** (kembali ke dashboard/modul) dan **ULANGI UJIAN** — sertifikat tidak tersedia |
| Hasil ujian lulus | Nama, nilai, status LULUS, tombol **LIHAT SERTIFIKAT** dan **UNDUH SERTIFIKAT** |
| Sertifikat | Diterbitkan hanya pada kelulusan **pertama kali**; nomor `SMI-BPSDMP-[TAHUN]-XXXXX` dan tanggal kelulusan (format "Jakarta, [tanggal] [bulan] [tahun]") **permanen**, tidak berubah pada refresh atau unduh ulang |
| Sertifikat 2 halaman | Halaman depan (sertifikat) + halaman belakang (outline 10 modul & info penyelesaian), **desain template asli tidak diubah** — nama/tanggal/nomor ditimpakan tepat pada posisi placeholder tanpa menutupi logo, tanda tangan, atau elemen desain lain |
| Unduh PDF | Tombol "UNDUH SERTIFIKAT (PDF)", 2 halaman resolusi tinggi (1316×924, sama dengan resolusi asli template), dihasilkan dengan pembangun PDF mandiri (tanpa dependensi CDN) sehingga berfungsi offline dan siap cetak |

## 5. Bank Soal & Sumber Konten

Bank soal (120 butir) ditranskripsi langsung dari bank pre-test/post-test pada keempat bahan
induk yang dilampirkan (masing-masing sudah memuat 30 soal + kunci jawaban resmi):

- 30 soal ISO 9001:2015 (Bahan_Claude_Elearning_ISO_9001_2015_BPSDMP.docx)
- 30 soal ISO 37001:2025 (Bahan_Claude_Elearning_ISO_37001_2025_BPSDMP.docx)
- 30 soal ISO 21001:2025 (Bahan_Claude_Elearning_ISO_21001_2025_BPSDMP.docx)
- 30 soal Integrasi SMI (Bahan_Claude_Elearning_SMI_BPSDMP_Integrasi_3_ISO.docx)

Ini melebihi ketentuan minimal (25+25+25+15 = 90 soal), memberi ruang randomisasi yang lebih luas.

Materi 10 modul disusun dengan memadukan (bukan menumpuk berurutan) substansi dari keempat
bahan induk sesuai struktur klausul yang sama, mengikuti prinsip integrasi yang digariskan
dalam prompt master: **"MUTU + INTEGRITAS + PEMBELAJARAN = SMI BPSDMP."**

Konten sudah mengikuti kendali substansi dari seluruh sumber, termasuk larangan eksplisit
seperti: tidak menyatakan ISO 37001 menjamin bebas penyuapan, tidak menyamakan konflik
kepentingan dengan penyuapan, tidak mengarahkan pegawai melakukan investigasi mandiri, dan
tidak menyatakan kepuasan peserta otomatis sama dengan efektivitas pembelajaran.

## 6. Batasan Penting & Rekomendasi Produksi

**Status saat ini: prototipe fungsional berbasis penyimpanan lokal (localStorage).**

Setiap peserta yang membuka aplikasi ini di perangkat/browser tertentu akan memiliki data
progres, hasil ujian, dan sertifikat yang tersimpan **hanya di perangkat tersebut**. Ini cukup
untuk uji coba, demo, dan evaluasi konten oleh Tim SMI/FKAP, tetapi **belum memenuhi kebutuhan
LMS produksi untuk seluruh pegawai BPSDMP**, karena:

1. **Tidak ada dasbor admin/rekap kelulusan lintas peserta** — setiap data hanya terlihat oleh
   peserta yang bersangkutan di perangkat itu.
2. **Keunikan nomor sertifikat** saat ini dijamin hanya dalam lingkup satu browser (menggunakan
   registry lokal). Untuk menjamin keunikan sesungguhnya di seluruh peserta BPSDMP, nomor harus
   diterbitkan oleh **satu sumber terpusat** (server/database), bukan dibuat di sisi klien.
3. **Data hilang jika peserta membersihkan data browser**, berganti perangkat, atau mengakses
   dari perangkat lain.

**Rekomendasi untuk tahap produksi:**
- Pindahkan penyimpanan (progres modul, attempt ujian, status kelulusan, nomor sertifikat) ke
  backend/database (mis. melalui LMS BPSDMP yang sudah ada, atau layanan backend sederhana).
- Autentikasi peserta menggunakan akun kepegawaian/SSO agar identitas peserta terverifikasi
  (saat ini nama diisi bebas oleh peserta sendiri sesuai spesifikasi awal).
- Penerbitan nomor sertifikat dilakukan di server agar keunikan terjamin secara global.
- Tambahkan dasbor pelaporan bagi Tim SMI/FKAP untuk memantau tingkat penyelesaian dan
  kelulusan seluruh pegawai.

Struktur data pada `app.js` (fungsi `defaultState()`, `saveState()`, `loadState()`) sudah
dirancang modular sehingga migrasi dari `localStorage` ke pemanggilan API backend dapat
dilakukan tanpa merombak antarmuka.

## 7. Kalibrasi Sertifikat

Posisi teks dinamis pada sertifikat (nama, tanggal, nomor) dikalibrasi berdasarkan piksel
terhadap file template asli (1316×924). Jika template sertifikat direvisi ukurannya di
kemudian hari, koordinat berikut di `app.js` (fungsi `drawFront` dan `drawBack`) perlu
disesuaikan ulang (dinyatakan sebagai fraksi dari lebar/tinggi gambar, `W`/`H`):

- Nama peserta: pusat teks pada `(0.497W, 0.463H)`, lebar maksimum `0.56W` dengan ukuran huruf
  otomatis mengecil untuk nama panjang.
- Tanggal (halaman depan): pusat teks pada `(0.460W, 0.747H)`.
- Nomor sertifikat (halaman depan): pusat teks pada `(0.843W, 0.961H)`.
- Tanggal penyelesaian (halaman belakang): rata kiri pada `(0.800W, 0.763H)`.
- Status kelulusan pada halaman belakang **tidak ditimpa** karena template sudah menampilkan
  "LULUS" secara statis dan sertifikat memang hanya diterbitkan saat peserta lulus.

## 8. Hasil Pengujian (Quality Assurance)

Seluruh skenario berikut telah diuji menggunakan automated end-to-end browser testing (Playwright)
pada build final — **23 dari 23 skenario PASS**, meliputi seluruh siklus hidup aplikasi dari
peserta baru sampai unduh sertifikat, pada tampilan desktop maupun mobile:

| # | Skenario | Hasil |
|---|---|---|
| 1 | Peserta baru melihat halaman Petunjuk Penggunaan sebelum mengisi nama | ✅ PASS |
| 2 | Form nama peserta muncul setelah petunjuk dilanjutkan | ✅ PASS |
| 3 | Nama "Budi Santoso" → otomatis tersimpan "BUDI SANTOSO" | ✅ PASS |
| 4 | Tombol "MULAI PEMBELAJARAN" tetap terkunci bila persetujuan nama belum dicentang | ✅ PASS |
| 5 | Tombol aktif setelah nama diisi **dan** persetujuan dicentang | ✅ PASS |
| 6 | Peserta baru diarahkan ke dashboard setelah submit | ✅ PASS |
| 7 | Ujian akhir tetap terkunci ketika modul baru dibuka sebagian (mis. hanya tab Materi) | ✅ PASS |
| 8 | Modul **tidak** dianggap selesai hanya karena tab Materi dibuka | ✅ PASS |
| 9 | Progres mencapai 100% hanya setelah seluruh 6 bagian × 10 modul benar-benar dikerjakan | ✅ PASS |
| 10 | Seluruh 10 modul berstatus "selesai" (bukan hanya materi+knowledge check) | ✅ PASS |
| 11 | Ujian akhir terbuka setelah 10 modul benar-benar 100% selesai | ✅ PASS |
| 12 | 22/30 benar → nilai 73,33 → BELUM LULUS | ✅ PASS |
| 13 | Halaman hasil gagal menampilkan area/kategori yang perlu diperkuat | ✅ PASS |
| 14 | Tombol PELAJARI KEMBALI (kembali ke modul) dan ULANGI UJIAN tersedia saat gagal | ✅ PASS |
| 15 | Sertifikat **tidak** diterbitkan ketika peserta belum lulus | ✅ PASS |
| 16 | Ujian diulang, 23/30 benar → nilai 76,67 → LULUS | ✅ PASS |
| 17 | Sertifikat diterbitkan otomatis setelah lulus (nomor, tanggal, nilai tersimpan) | ✅ PASS |
| 18 | Data sertifikat (nomor & tanggal) tetap sama setelah **refresh browser** | ✅ PASS |
| 19 | Progres pembelajaran tetap 100% setelah refresh (data tidak hilang) | ✅ PASS |
| 20 | Unduh sertifikat PDF berhasil, file valid (~500 KB, 2 halaman, siap cetak) | ✅ PASS |
| 21 | Dua peserta berbeda mendapat nomor sertifikat yang berbeda | ✅ PASS |
| 22 | Dashboard tampil baik pada viewport mobile (iPhone 13) | ✅ PASS |
| 23 | Bagian Benar/Keliru dan navigasi tab dapat digunakan dengan baik di mobile | ✅ PASS |

Validasi tambahan pada file PDF hasil unduhan (menggunakan `pdfinfo`/`pdftoppm`):
2 halaman, ukuran 1316×924 pt (sama dengan resolusi asli template), tidak terenkripsi,
nama/tanggal/nomor sertifikat terbaca jelas dan tidak menutupi tanda tangan atau logo.

## 9. Placeholder yang Perlu Dilengkapi Tim SMI/FKAP

Beberapa data institusional spesifik (kanal pelaporan WBS resmi, batas nominal gratifikasi,
sanksi, dan detail kebijakan internal lain yang belum disahkan pada saat bahan ini disusun)
**tidak dicantumkan** dalam materi karena tidak tersedia dalam bahan induk yang dilampirkan,
sesuai instruksi eksplisit di prompt master untuk tidak mengarang data semacam ini. Modul 6
dan Modul 10 mengarahkan pegawai ke "mekanisme resmi" secara umum tanpa menyebut URL/nomor
kontak spesifik — Tim SMI/FKAP perlu melengkapi ini sebelum publikasi resmi, idealnya melalui
pembaruan langsung pada `data.js` (bagian modul 6 dan 10) begitu kebijakan resminya tersedia.

## 10. Langkah Lanjutan yang Disarankan

1. Review substansi oleh Tim SMI/FKAP dan pemilik proses (wajib sebelum publikasi, sesuai
   ketentuan pada seluruh bahan induk).
2. Lengkapi placeholder kanal pelaporan resmi (lihat Bagian 9).
3. Uji cetak fisik sertifikat PDF untuk memastikan kualitas cetak sesuai kebutuhan (resolusi
   saat ini mengikuti resolusi asli template, 1316×924 piksel/pt — dapat ditingkatkan bila
   diperlukan cetak resolusi lebih tinggi).
4. Bila akan digunakan oleh banyak pegawai secara resmi, rencanakan migrasi penyimpanan data
   ke backend terpusat sesuai Bagian 6.
5. Pertimbangkan integrasi dengan LMS/SSO BPSDMP yang sudah ada, bila tersedia.
