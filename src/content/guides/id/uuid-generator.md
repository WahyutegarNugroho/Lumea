---
title: "Panduan Generator UUID v4"
description: "Hasilkan pengidentifikasi UUID v4 standar RFC 4122 secara kriptografis untuk database, API, dan sistem terdistribusi."
category: "dev"
toolId: "uuid-generator"
---
Universally Unique Identifier (UUID) adalah pengidentifikasi 128-bit berisi 32 digit heksadesimal. UUID Versi 4 memakai keacakan kriptografis agar setiap layanan dapat membuat ID unik tanpa koordinasi pusat.

### Pilihan Format

- **Huruf Besar (`A-F`)** mengubah huruf heksadesimal ke kapital bila sistem atau basis data Anda memerlukannya.
- **Pakai Tanda Hubung (`-`)** mempertahankan format standar `8-4-4-4-12`, atau matikan untuk menghasilkan token kompak 32 karakter.
- **Array JSON** membungkus seluruh UUID langsung menjadi array JSON valid untuk fixture pengujian atau payload API.

### Cara Menggunakan

1. Atur jumlah antara `1` hingga `100` (atau klik preset cepat `1`, `5`, `10`, `25`, `50`).
2. Atur opsi huruf besar, tanda hubung, atau Array JSON sesuai kebutuhan.
3. Klik **Hasilkan UUID**, lalu salin hasilnya atau unduh sebagai file teks.

### Privasi

Seluruh UUID dihasilkan secara lokal di memori peramban melalui `crypto.getRandomValues()` tanpa mengirim apa pun ke server.
