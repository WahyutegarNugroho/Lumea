---
title: "Panduan Konverter Gambar ke Base64"
description: "Ubah gambar PNG, JPG, WebP, SVG, GIF, atau ICO menjadi Data URI, Base64 murni, tag HTML img, dan CSS url()."
category: "image"
toolId: "image-to-base64"
---
Sematkan ikon kecil, logo vektor, atau aset UI langsung di dalam HTML, CSS, atau payload JSON tanpa memerlukan permintaan HTTP tambahan.

### Format Output Tersedia

- **Data URI** menyertakan header `data:image/...;base64,` lengkap dan langsung dikenali browser.
- **Base64 Murni** membuang prefix header sehingga menyisakan string karakter Base64 saja.
- **Tag `<img>`** menghasilkan elemen HTML lengkap beserta atribut `alt` dan ukuran piksel otomatis bila terbaca.
- **CSS `url()`** membungkus hasil Data URI menjadi deklarasi `background-image` yang siap ditempel ke stylesheet.

### Cara Menggunakan

1. Unggah gambar lewat area seret-dan-lepas, atau klik **Coba Gambar Contoh** untuk langsung mencoba.
2. Periksa pratinjau gambar beserta dimensi piksel, tipe MIME, dan perbandingan ukuran Base64.
3. Pilih tab format output yang diinginkan, lalu klik **Salin Hasil** atau **Unduh TXT**.

### Privasi

Pembacaan file dan encoding Base64 berjalan sepenuhnya di memori peramban melalui FileReader Web API tanpa unggahan server.
