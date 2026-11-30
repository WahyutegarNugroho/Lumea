---
title: "Panduan Encoder dan Decoder Base64"
description: "Enkode maupun dekode teks UTF-8 ke format Base64 standar atau URL-safe secara instan di browser."
category: "dev"
toolId: "base64"
---
Base64 mengubah teks UTF-8 maupun data biner menjadi rangkaian karakter ASCII agar payload aman dikirim lewat URL, field JSON, atau header HTTP.

### Cara Menggunakan

1. Ketik atau tempel teks di panel **Teks Normal** untuk langsung menghasilkan string Base64, atau klik **Contoh** untuk mencoba.
2. Tempel string Base64 di panel **Tersandi Base64** untuk mendekodenya kembali menjadi teks terbaca.
3. Aktifkan opsi **Base64 URL-Safe** bila Anda memerlukan format `-` dan `_` tanpa tanda `=` (umum untuk token JWT maupun parameter URL).

### Penggunaan Umum

- Menyematkan data URI gambar atau SVG ringkas ke dalam HTML dan CSS
- Mengirim token atau parameter UTF-8 secara aman melalui header API
- Menyimpan cuplikan konfigurasi multibaris di dalam string JSON

### Privasi

Seluruh proses konversi berjalan lokal di memori browser Anda tanpa mengunggah data ke server mana pun.
