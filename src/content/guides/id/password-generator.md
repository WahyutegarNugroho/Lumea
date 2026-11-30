---
title: "Menghasilkan Kata Sandi yang Aman Secara Kriptografis"
description: "Mengapa Web Crypto API bebas modulo bias penting untuk membuat kata sandi acak yang benar-benar kuat."
category: "dev"
toolId: "password-generator"
---
Kata sandi yang kuat bergantung pada keacakan kriptografis. Kata sandi yang terlihat acak oleh manusia tetap rentan jika dihasilkan memakai fungsi biasa seperti `Math.random()`.

### Keunggulan Web Crypto & Bebas Bias

Lumea menggunakan metode `crypto.getRandomValues()` dari **Web Crypto API** disertai *rejection sampling* agar peluang setiap karakter benar-benar seragam tanpa *modulo bias*. Setiap kombinasi aktif (huruf besar, huruf kecil, angka, simbol) juga dijamin muncul minimal satu kali sebelum diacak ulang secara kriptografis.

### Perhitungan Entropi Nyata

Kekuatan kata sandi diukur langsung dalam satuan **bit entropi** berdasarkan panjang dan total karakter di kumpulan aktif. Gunakan minimal **16 karakter** dengan kombinasi lengkap untuk mencapai kekuatan tinggi (96+ bit), dan aktifkan opsi **Hindari karakter mirip** (`0`, `O`, `o`, `1`, `l`, `I`) bila sandi perlu dibaca atau diketik manual.

### Privasi

Seluruh proses pembangkitan berlangsung lokal di memori peramban Anda. Kata sandi tidak pernah dicatat, dikirim, maupun disimpan ke server mana pun.
