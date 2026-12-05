# Dokumentasi Teknis Lumea App

Dokumen ini menjelaskan arsitektur teknis, struktur kode, manajemen dependensi, mekanisme keamanan, sistem i18n/routing, worker WebAssembly, serta pipeline verifikasi proyek `lumea-app`.

---

## 1. Gambaran Umum Arsitektur

`lumea-app` dibangun dengan **Astro v7.4** (`output: "static"`, adapter `@astrojs/vercel` v12) dipadukan dengan **React 19** melalui pola Island Architecture:

1. **Static HTML Shell (Astro)**: Seluruh halaman beranda, 36 halaman alat dalam 3 bahasa (`en`, `id`, `es`), daftar blog, serta 108 halaman panduan dirender menjadi HTML statis saat build (`222` halaman statis total).
2. **Client-Only Interactive Islands (React)**: Komponen interaktif di `src/components/tools/*.tsx` dimuat secara eksklusif di sisi klien menggunakan direktif `client:only="react"` sehingga API browser (`Canvas`, `FileReader`, `Web Crypto`, `Worker`, `WebAssembly`, `DOMParser`) tidak dijalankan pada tahap SSG Node.js.
3. **Pemrosesan Tanpa Backend Lumea**: Tidak ada API server atau database pada proyek ini. Seluruh 32 alat internal beroperasi langsung di memori browser, sedangkan 4 halaman konversi Office (`word-to-pdf`, `excel-to-pdf`, `pdf-to-word`, `pdf-to-excel`) menampilkan kartu delegasi eksternal menuju iLovePDF.

---

## 2. Tech Stack dan Versi Utama

Berdasarkan `package.json` dan `pnpm-lock.yaml`:

| Komponen | Paket / Versi | Catatan Implementasi |
|---|---|---|
| Core Framework | `astro@^7.4.14` | Compiler Rust default (`@astrojs/compiler-rs`), Vite 8 / Rolldown |
| Vercel Adapter | `@astrojs/vercel@^12.0.0` | Target static output ke `.vercel/output/static` |
| React Integration | `@astrojs/react@^7.1.9`, `react@^19.2.6` | Seluruh island menggunakan `client:only="react"` |
| Styling | `tailwindcss@^4.3.0`, `@tailwindcss/vite@^4.3.0` | Theme tokens Material Design 3 di `src/styles/global.css` |
| Typography | `@fontsource/plus-jakarta-sans` | Font di-bundle lokal di `BaseLayout.astro` |
| PDF & Arsip | `pdf-lib@1.17.1`, `pdfjs-dist@^6.5.438`, `jspdf@^4.2.1`, `fflate@^0.8.3` | Worker `pdfjs-dist` disajikan lokal via `public/pdf.worker.min.mjs` |
| Dokumen | `mammoth@^1.12.0`, `docx@^9.6.1`, `docx-preview@^0.4.1`, `@matbee/libreoffice-converter@^2.7.2` | `mammoth` + `@xmldom/xmldom@0.8.15` |
| AI & Vision | `@huggingface/transformers@^4.3.2`, `tesseract.js@^7.0.0`, `@tensorflow/tfjs-core`, `@mediapipe/selfie_segmentation` | Eksekusi model ONNX/OCR di Web Worker |
| Keamanan | `dompurify@^3.5.1`, Web Crypto API | Sanitasi HTML/SVG dan enkripsi `AES-GCM` 256-bit |
| Pengujian | `vitest@^4.1.6`, `jsdom@^29.1.1`, `@astrojs/check@^0.9.12` | 34 file test, 222 test case |
| Runtime & Package Manager | Node `>=22.23.4`, `pnpm@11.17.0` | Konfigurasi `allowBuilds` di `pnpm-workspace.yaml` |

### Overrides & Workspace Policies
- `package.json#overrides`: `"cross-spawn": "^7.1.2"` untuk menutup CVE pada rantai dependensi `execa`.
- `pnpm-workspace.yaml`: Mengaktifkan `allowBuilds` secara eksplisit untuk `core-js`, `esbuild`, `sharp`, dan `tesseract.js`, serta menonaktifkan `onnxruntime-node` dan `protobufjs` (menghindari error `[ERR_PNPM_IGNORED_BUILDS]` saat instalasi di Vercel).

---

## 3. Struktur Direktori

```text
lumea-app/
├── public/
│   ├── pdf.worker.min.mjs        # Worker PDF.js versi 6.5.438 (sinkron dengan package.json)
│   ├── sw.js                     # Service Worker PWA (cache 'lumea-v3', network-first navigasi)
│   ├── wasm/                     # Aset LibreOffice WASM terkompresi (.gz)
│   └── manifest.webmanifest      # Manifest PWA
├── src/
│   ├── components/
│   │   ├── tools/                # 37 file komponen tool (.tsx) + test komponen (*.test.tsx)
│   │   └── ui/                   # Komponen UI bersama (CommandPalette, Dropzone, ErrorBoundary,
│   │                             # FavoriteButton, LanguagePicker, PrivacyShieldCard, ThemeToggle,
│   │                             # ToastProvider, ToolCard, withErrorBoundary)
│   ├── content/
│   │   └── guides/               # 108 file panduan Markdown (36 tool x 3 bahasa: en, id, es)
│   ├── layouts/
│   │   ├── BaseLayout.astro      # Shell global (navigasi rail/mobile, PWA, theme, toaster)
│   │   └── ToolLayout.astro      # Wrapper halaman tool (breadcrumb, JSON-LD, guide Markdown)
│   ├── lib/
│   │   ├── hooks/                # useCopyToClipboard.ts, useDownload.ts
│   │   ├── *Utils.ts             # Pure helper teruji untuk tiap tool (AES, Diff, Color, PDF, dll.)
│   │   ├── *.test.ts             # Unit test Vitest untuk modul logika
│   │   ├── bgRemovalWorker.ts    # Web Worker inferensi ONNX (@huggingface/transformers)
│   │   ├── vectorizerWorker.ts   # Web Worker tracing gambar ke SVG
│   │   ├── docxToPdf.ts          # Parser, normalizer OOXML, sanitasi DOM, dan engine print DOCX
│   │   ├── libreOfficeWasm.ts    # Loader & CacheStorage manager untuk LibreOffice WASM
│   │   ├── pdfCompressorHelper.ts# Re-encode JPEG/PNG & bounded FlateDecode raster stream
│   │   ├── pdfUtils.ts           # Loader PDF.js terpusat + konversi halaman ke dataURL/bytes
│   │   ├── i18n.ts               # Resolusi terjemahan, deteksi locale, dan lokalisasi path
│   │   ├── routing.ts            # Generator getI18nPaths() dan getI18nContentPaths()
│   │   ├── recentTools.ts        # Manajemen state recent_tools di localStorage
│   │   └── tools.ts              # Single source of truth registry ALL_TOOLS (36 tool)
│   ├── locales/                  # en.json, id.json, es.json (masing-masing 1.134 key)
│   ├── pages/
│   │   ├── [...lang]/
│   │   │   ├── blog/             # index.astro dan [...slug].astro
│   │   │   ├── dev/              # 9 halaman developer tools
│   │   │   ├── image/            # 11 halaman image tools
│   │   │   ├── pdf/              # 12 halaman PDF tools
│   │   │   └── text/             # 4 halaman text tools
│   │   ├── index.astro           # Halaman utama (Inggris + fallback locale shared)
│   │   ├── id/index.astro        # Wrapper beranda bahasa Indonesia
│   │   └── es/index.astro        # Wrapper beranda bahasa Spanyol
│   ├── styles/
│   │   └── global.css            # Directive Tailwind v4 + token warna M3 & tipografi
│   ├── content.config.ts         # Skema Zod Astro Content Collections untuk guides
│   └── middleware.ts             # Header isolasi dan keamanan pada preview/SSR
├── astro.config.mjs              # Konfigurasi Astro 7, Vite headers, i18n, dan Vercel adapter
├── eslint.config.mjs             # ESLint 9 + typescript-eslint + astro + react-hooks
├── tsconfig.json                 # astro/tsconfigs/strict, exclude public/ dan dist/
├── vercel.json                   # HTTP security headers & COOP/COEP produksi di Vercel Edge
└── vitest.config.ts              # Test runner jsdom + @vitejs/plugin-react
```

---

## 4. Sistem Routing, Registry, dan i18n

1. **Tool Registry (`src/lib/tools.ts`)**:
   - `ALL_TOOLS: ToolDefinition[]` menyimpan seluruh 36 tool dengan properti `id`, `title`, `description`, `href`, `category` (`pdf | image | text | dev`), `icon`, `engine`, dan opsional `isExternal`.
   - Badge kategori di beranda (`src/pages/index.astro`) dan daftar di `CommandPalette.astro` dihitung/dibaca langsung dari `ALL_TOOLS` agar selalu sinkron.
2. **Routing & Locale (`src/lib/routing.ts`, `src/lib/i18n.ts`)**:
   - Locale aktif: `en` (tanpa prefix URL), `id` (`/id/...`), dan `es` (`/es/...`).
   - Halaman konten dan tool di bawah `src/pages/[...lang]/` mengekspor `getStaticPaths` menggunakan `getI18nPaths()` atau `getI18nContentPaths()` untuk menghasilkan varian statis untuk ketiga bahasa.
   - `getLocaleFromPath()` membaca segmen pertama URL sehingga tetap akurat untuk rute statis maupun nested blog slug.
3. **Content Collections (`src/content.config.ts`)**:
   - Koleksi `guides` memuat file Markdown dari `src/content/guides/` melalui loader `glob({ pattern: "**/*.md", base: "./src/content/guides" })`.
   - Setiap tool memiliki 3 file panduan terlokalisasi dengan frontmatter `title`, `description`, `category`, dan `toolId`.

---

## 5. Worker, WebAssembly, dan Engine Kritis

1. **PDF.js Worker (`src/lib/pdfUtils.ts`, `public/pdf.worker.min.mjs`)**:
   - `loadPdfjs()` mengonfigurasi `lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'`.
   - Setiap pembaruan versi `pdfjs-dist` wajib menyalin ulang `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` ke `public/pdf.worker.min.mjs`.
2. **Background Remover (`src/lib/bgRemovalWorker.ts`, `bgMaskRefinement.ts`, `bgCompositor.ts`)**:
   - Memuat model `briaai/RMBG-1.4` (kuantisasi `q8`) via `@huggingface/transformers` di Web Worker dengan backend ONNX WASM (`numThreads` adaptif hingga 4 thread apabila `SharedArrayBuffer` / COOP+COEP aktif).
3. **LibreOffice WASM & DOCX Engine (`src/lib/libreOfficeWasm.ts`, `src/lib/docxToPdf.ts`)**:
   - `ensureLibreOfficeWasmReady()` mengunduh aset terkompresi `/wasm/soffice.wasm.gz` dan `/wasm/soffice.data.gz`, mengekstraknya via `DecompressionStream` (fallback `fflate.gunzipSync`), dan menyimpan hasilnya di CacheStorage `lumea-libreoffice-wasm-v1`.
   - `docxToPdf.ts` mencakup normalisasi XML OpenXML (`normalizeDocxForFidelity`), fallback parser DOM (`parseDocxToHtml`), penyesuaian DOM pasca-render (`fixRenderedDocxDom`), serta eksport vektor dan raster PDF.
4. **Kriptografi Lokal (`src/lib/aesCryptoUtils.ts`)**:
   - Menggunakan Web Crypto API (`PBKDF2` SHA-256 `210.000` iterasi, salt 16 byte acak, IV 12 byte acak per enkripsi, `AES-GCM` 256-bit).
   - `generatePassphrase()` menggunakan `crypto.getRandomValues` dengan rejection sampling untuk menghindari modulo bias.

---

## 6. Arsitektur Keamanan & Privasi

1. **HTTP Security Headers (`vercel.json` & `src/middleware.ts`)**:
   - Isolasi cross-origin: `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp`.
   - Anti-clickjacking & MIME hardening: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
   - `Content-Security-Policy`: membatasi `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `worker-src 'self' blob:`, `img-src 'self' data: blob:`, serta hanya mengizinkan domain CDN yang dibutuhkan worker AI/OCR (`cdn.jsdelivr.net`, `huggingface.co`, `*.huggingface.co`, `*.hf.co`). Pada Vercel (HTTPS) ditambahkan `Strict-Transport-Security` dan `upgrade-insecure-requests`.
2. **Sanitasi Markup & Iframe Print (`docxToPdf.ts`, `MarkdownEditor.tsx`, `SvgToPng.tsx`)**:
   - HTML Markdown (`MarkdownEditor.tsx`) dan SVG upload (`SvgToPng.tsx`) disanitasi menggunakan `DOMPurify` v3.5.1; fitur salin HTML hanya menyalin `sanitizedHtml`.
   - Output DOM `docx-preview` dibersihkan melalui `sanitizeDocxDomElement` dan `sanitizeDocxRenderedHtml` (`FORCE_BODY: true`, `HTML_INTEGRATION_POINTS: { foreignobject: true }`) yang menghapus elemen eksekusi (`script`, `iframe`, `object`, dll.), atribut `on*`/`srcdoc`, URI `javascript:`/`vbscript:`/`data:` non-gambar, serta `@import`/`expression(` CSS.
   - `printDocxVector` menggunakan `iframe` ber-atribut `sandbox="allow-modals allow-same-origin"`, meng-escape `documentTitle`, dan membatasi stylesheet header ke `<style>` aman serta `<link>` same-origin.
   - Konstruksi kartu dinamis di `index.astro` dan `CommandPalette.astro` menggunakan `document.createElement` + `textContent` tanpa `innerHTML` string interpolation.
3. **Batas Ukuran & Anti-ZIP/Zlib Bomb**:
   - `safeUnzipDocx` (`docxToPdf.ts`): membatasi file `.docx` maks. `50 MB` terkompresi, `150 MB` total hasil ekstraksi, dan maks. `2.000` entri ZIP.
   - `safeUnzlibRaster` (`pdfCompressorHelper.ts`): menggunakan `fflate.Unzlib` streaming dengan batas dimensi `16.384 px`, stream terkompresi maks. `32 MB`, dan output dekompresi maks. `100 MB` sesuai kebutuhan piksel `(width * 3 + 1) * height`.
   - `Dropzone.tsx`: menerapkan batas default `200 MB` (`maxSizeBytes`) per file.
4. **Service Worker (`public/sw.js`)**:
   - Memakai cache `lumea-v3` dan strategi `networkFirstWithCache` untuk request navigasi serta aset statis agar perubahan header keamanan dan hash JS segera aktif saat online. Request `/wasm/` diteruskan langsung ke jaringan/CacheStorage utama.

---

## 7. Standar Responsif & Mode Portrait

- **Shell Mobile (`< 768px`)**: Navigation rail kiri digantikan Top App Bar sticky (`h-14`) dan Bottom Navigation Bar (`fixed bottom-0`) dengan `pb-[env(safe-area-inset-bottom)]` serta padding bawah footer `pb-28 md:pb-6`.
- **Tap Target & Reflow**: Kontrol interaktif mobile di komponen inti (`BaseLayout`, `CommandPalette`, `LanguagePicker`, `index.astro`, `PdfOrganizer`, `PdfMerge`, `PdfToJpg`, `PdfWatermark`, `WordToPdfClient`, `BackgroundRemover`) mengikuti area sentuh minimum `44x44 px`, `flex-wrap` untuk input range, tab split untuk layar `< lg`, dan grid adaptif (`grid-cols-2 sm:grid-cols-4`).

---

## 8. Pipeline Verifikasi & CI

Urutan pemeriksaan standar sebelum rilis:

```bash
pnpm install --frozen-lockfile
npx astro check
npm test
npm run lint
npm run build
```

Cakupan pengujian saat ini:
- **Type check**: `npx astro check` memvalidasi seluruh file `.ts`, `.tsx`, dan `.astro` (strict mode).
- **Unit & component test**: `npm test` menjalankan 34 suite (222 test) di `vitest` (`jsdom`), termasuk pengujian utilitas tool, AES-GCM, batas dekompresi, dan sanitasi DOM/print.
- **Produksi build**: `npm run build` menghasilkan `222` halaman statis dan menyalin artefak ke `.vercel/output/static`.
