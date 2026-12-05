# Lumea App - Platform Utilitas Web Client-Side

![Astro](https://img.shields.io/badge/Astro-7.4-FF5D01?logo=astro&logoColor=white&style=flat-square)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white&style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white&style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white&style=flat-square)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-12-0055FF?logo=framer&logoColor=white&style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Ready-5A0FC8?logo=pwa&logoColor=white&style=flat-square)
![Vercel](https://img.shields.io/badge/Vercel-Deploy-000000?logo=vercel&logoColor=white&style=flat-square)
![License](https://img.shields.io/badge/License-MIT-F0DB4F?style=flat-square)

---

## Ringkasan Proyek

**Lumea App** adalah platform utilitas web berbasis PWA yang menyediakan **36 alat produktivitas** (PDF, gambar, teks, dan developer) yang berjalan langsung di browser pengguna tanpa upload file ke server aplikasi. Didukung antarmuka Material Design 3 adaptif (tema terang dan gelap), dukungan tiga bahasa (`en`, `id`, `es` dengan 1.134 key terjemahan per bahasa), 108 artikel panduan (36 alat x 3 bahasa), Command Palette (`Ctrl+K`), serta penyimpanan favorit dan riwayat lokal di `localStorage`.

---

## Masalah yang Diselesaikan

1. **Privasi & Kontrol Data**: Alat utilitas daring konvensional umumnya mengunggah dokumen sensitif ke server pihak ketiga. Lumea menjalankan pemrosesan di memori peramban (`ArrayBuffer`, Canvas, WebAssembly, Web Crypto, dan Web Workers).
2. **Latensi Upload/Download**: Berkas diproses secara lokal tanpa waktu tunggu unggah ke backend.
3. **Akses Tanpa Paywall atau Akun**: Seluruh 36 alat dapat langsung digunakan tanpa registrasi dan tanpa iklan.
4. **Antarmuka Konsisten di Desktop & Mobile**: Navigasi rail untuk layar lebar dan bottom navigation bar untuk perangkat mobile portrait.

---

## Katalog 36 Alat Utama

### PDF Tools (12 alat)
| Alat | Deskripsi | Mesin |
|------|-----------|-------|
| **Organize PDF** | Susun ulang, putar, tambah halaman kosong, dan hapus halaman PDF | `pdf-lib` + `pdfjs-dist` |
| **Merge PDF** | Gabungkan beberapa PDF dengan filter rentang halaman | `pdf-lib` + `pdfjs-dist` |
| **Split PDF** | Ekstrak atau pisahkan halaman PDF sesuai rentang | `pdf-lib` + `pdfjs-dist` |
| **Rotate PDF** | Rotasi halaman PDF secara permanen | `pdf-lib` + `pdfjs-dist` |
| **Watermark PDF** | Tambahkan watermark teks atau gambar dengan kontrol posisi | `pdf-lib` + `pdfjs-dist` |
| **Compress PDF** | Perkecil ukuran PDF dengan optimasi stream dan raster | `pdf-lib` + `fflate` |
| **JPG to PDF** | Konversi gambar JPG/PNG ke dokumen PDF | `jsPDF` |
| **PDF to JPG** | Ekstrak halaman PDF menjadi gambar JPG + arsip ZIP | `pdfjs-dist` + `fflate` |
| **Word to PDF** * | Konversi Word ke PDF | Delegasi eksternal (iLovePDF) |
| **Excel to PDF** * | Konversi Excel ke PDF | Delegasi eksternal (iLovePDF) |
| **PDF to Word** * | Konversi PDF ke dokumen Word | Delegasi eksternal (iLovePDF) |
| **PDF to Excel** * | Konversi PDF ke spreadsheet Excel | Delegasi eksternal (iLovePDF) |

> Catatan (*): Halaman `Word to PDF`, `Excel to PDF`, `PDF to Word`, dan `PDF to Excel` saat ini mendelegasikan konversi ke layanan eksternal iLovePDF demi menjaga akurasi tata letak kompleks. Repositori juga memuat modul eksperimental/engine konversi DOCX lokal di `src/lib/docxToPdf.ts` dan `src/lib/libreOfficeWasm.ts`.

### Image Tools (11 alat)
| Alat | Deskripsi |
|------|-----------|
| **Image Compressor** | Kompresi ukuran gambar JPG, PNG, WebP di browser |
| **Background Remover** | Penghapus latar belakang AI client-side dengan ONNX WASM (`@huggingface/transformers`) & kustomisasi backdrop |
| **SVG Vectorizer** | Konversi gambar raster ke SVG vektor di Web Worker (`imagetracerjs`) |
| **Image Resizer** | Ubah dimensi gambar dengan rasio terkunci atau bebas |
| **Image Cropper** | Potong dan putar gambar secara interaktif |
| **Format Converter** | Konversi massal JPG, PNG, WebP, dan ICO |
| **SVG to PNG** | Sanitasi SVG via `DOMPurify` dan render resolusi tinggi ke PNG |
| **QR Generator** | Buat kode QR kustom (`qrcode`) |
| **Barcode Generator** | Buat berbagai standar barcode (`bwip-js`) |
| **Image to Text (OCR)** | Ekstraksi teks multi-bahasa via `tesseract.js` |
| **Image to Base64** | Konversi gambar ke Data URI, raw Base64, snippet HTML `<img>`, dan CSS `url()` |

### Text Tools (4 alat)
| Alat | Deskripsi |
|------|-----------|
| **Word Counter** | Hitung kata, karakter, kalimat, paragraf, dan estimasi waktu baca |
| **Case Converter** | Ubah kapitalisasi teks (`UPPERCASE`, `lowercase`, `Title Case`, `camelCase`, `snake_case`, dll.) |
| **Lorem Ipsum** | Generator teks placeholder paragraf, kalimat, atau kata |
| **Markdown Editor** | Editor Markdown real-time dengan preview tersanitasi (`marked` + `DOMPurify`) |

### Developer Tools (9 alat)
| Alat | Deskripsi |
|------|-----------|
| **JSON Formatter** | Format, minify, dan validasi struktur JSON |
| **Code Formatter** | Beautify HTML, CSS, JavaScript, dan TypeScript (`prettier`) |
| **Base64 Tool** | Encode/decode string UTF-8 dan file ke Base64 |
| **AES Encrypt / Decrypt** | Enkripsi & dekripsi teks menggunakan Web Crypto `AES-GCM` 256-bit dan `PBKDF2` (210.000 iterasi) |
| **Password Generator** | Generator kata sandi kustom berbasis `crypto.getRandomValues` |
| **URL Tool** | Encode dan decode URL / query component |
| **UUID Generator** | Generator UUID v4 berbasis `crypto.randomUUID` |
| **Diff Checker** | Perbandingan dua teks mode Side-by-Side dan Unified dengan highlight token |
| **Color Picker** | Spektrum 2D, konversi HSB/RGB/Lab/CMYK/HEX, snapping Web Colors, dan rasio kontras WCAG |

---

## Fitur Platform

- **Pemrosesan Lokal**: 32 dari 36 alat aktif memproses seluruh data di browser tanpa upload ke backend Lumea (4 alat konversi Office menggunakan delegasi iLovePDF yang teridentifikasi jelas di UI).
- **Multi-Bahasa (i18n)**: Dukungan rute statis `en` (default), `id`, dan `es` (`1.134` key per bahasa).
- **Tema Gelap/Terang**: Konfigurasi Tailwind CSS v4 dengan token Material Design 3 dan penyimpanan preferensi di `localStorage`.
- **PWA & Isolation Headers**: Service Worker (`lumea-v3`) dengan strategi network-first untuk navigasi halaman dan header `COOP`/`COEP` untuk dukungan WebAssembly multi-thread.
- **Keamanan Client-Side**: Sanitasi HTML/SVG dengan `DOMPurify`, validasi ukuran & batas dekompresi ZIP/zlib, serta kebijakan `Content-Security-Policy`, `X-Frame-Options: DENY`, dan `X-Content-Type-Options: nosniff`.
- **Panduan & SEO**: 108 artikel panduan Markdown tervalidasi Zod via Astro Content Collections, JSON-LD `SoftwareApplication`, `hreflang`, dan sitemap XML otomatis.

---

## Tech Stack

| Layer | Teknologi |
|-------|-----------|
| Framework & Compiler | Astro `7.4` (`output: "static"` + `@astrojs/vercel` `12.0`), Vite `8` / Rolldown |
| UI Library | React `19` (`client:only="react"`), Framer Motion `12`, Lucide React |
| Styling & Fonts | Tailwind CSS v4 (`@tailwindcss/vite`), `@fontsource/plus-jakarta-sans` |
| PDF & Dokumen | `pdf-lib`, `pdfjs-dist` (`6.5`), `jspdf`, `jspdf-autotable`, `fflate`, `mammoth`, `docx-preview`, `@matbee/libreoffice-converter` |
| Gambar, OCR & AI | `browser-image-compression`, `imagetracerjs`, `html2canvas`, `html-to-image`, `tesseract.js`, `@huggingface/transformers`, `@mediapipe/selfie_segmentation`, `@tensorflow/tfjs-core` |
| Keamanan & Utilitas | `dompurify` (`3.5`), `marked`, `qrcode`, `bwip-js`, `prettier`, `clsx`, `tailwind-merge`, `react-hot-toast`, `@dnd-kit/*` |
| Kualitas & Testing | TypeScript `5.9` (`strict`), `@astrojs/check`, Vitest `4` (`jsdom`), ESLint `9`, Prettier `3` |

---

## Cara Menjalankan Secara Lokal

### Prasyarat
- Node.js `>= 22.23.4`
- pnpm `>= 11.x` (proyek menggunakan `pnpm@11.17.0` dengan `pnpm-lock.yaml`)

### Langkah Instalasi
```bash
git clone https://github.com/WahyutegarNugroho/Lumea.git
cd Lumea
pnpm install --frozen-lockfile
pnpm dev
```

Buka `http://localhost:4321` di browser.

### Perintah yang Tersedia
| Perintah | Fungsi |
|----------|--------|
| `pnpm dev` | Menjalankan server pengembangan lokal (`localhost:4321`) |
| `pnpm build` | Build produksi statis ke `dist/` dan output Vercel |
| `pnpm preview` | Menjalankan server preview lokal dari hasil build produksi |
| `pnpm test` | Menjalankan seluruh 34 test suite (222 unit/component test) di Vitest |
| `pnpm astro check` | Pemeriksaan tipe TypeScript dan integritas file `.astro` |
| `pnpm lint` | Menjalankan ESLint untuk file `.ts`, `.tsx`, dan `.astro` |
| `pnpm format` | Memformat kode dengan Prettier + `prettier-plugin-astro` |

---

## Dokumentasi Terkait

- [TECHNICAL.md](TECHNICAL.md) - Dokumentasi arsitektur, alur data, keamanan, routing, WASM/Worker, dan pipeline build.
- [DESIGN.md](DESIGN.md) - Arah desain visual dan standar UI.
- [agents.md](agents.md) - Kontrak dan panduan operasional untuk AI coding agent di repositori ini.

---

## Lisensi

Proyek ini dirilis di bawah lisensi MIT.
