---
title: "Panduan Encoder dan Decoder URL"
description: "Enkode serta dekode URL lengkap maupun parameter kueri dengan standar percent-encoding di browser."
category: "dev"
toolId: "url-tool"
---
Percent-encoding mengubah spasi, simbol khusus, dan karakter non-ASCII menjadi kode `%XX` agar tautan maupun parameter API aman dikirim lewat internet.

### Mode Komponen vs URL Utuh

- **Komponen (`encodeURIComponent`)** mengenkode pemisah URL (`/`, `?`, `&`, `=`, `:`), cocok untuk mengamankan nilai parameter kueri atau tautan redirect.
- **URL Utuh (`encodeURI`)** mempertahankan skema `https://`, domain, serta pembatas jalur sambil tetap mengenkode spasi dan huruf Unicode.
- Aktifkan **Ubah + menjadi spasi** saat mendekode kueri formulir web (`application/x-www-form-urlencoded`) yang mewakili spasi dengan karakter `+`.

### Cara Menggunakan

1. Pilih mode **Komponen** atau **URL Utuh**, atau klik **Contoh** untuk memuat tautan uji coba.
2. Ketik atau tempel teks di panel kiri untuk menghasilkan format tersandi, atau tempel URL tersandi di panel kanan untuk langsung mendekodekannya.
3. Klik **Salin Teks URL** atau **Salin URL Tersandi** untuk menyalin hasil secara cepat.

### Privasi

Seluruh proses penyandian dan dekode berjalan lokal di memori browser Anda tanpa mengunggah data ke server.
