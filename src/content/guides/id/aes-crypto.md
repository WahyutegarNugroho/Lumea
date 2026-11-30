---
title: "Panduan Enkripsi dan Dekripsi AES"
description: "Enkripsi serta dekripsi teks rahasia secara lokal di browser menggunakan AES-GCM 256-bit dan PBKDF2."
category: "dev"
toolId: "aes-crypto"
---
Amankan catatan rahasia, token API, atau kredensial konfigurasi langsung di peramban menggunakan enkripsi terautentikasi AES-GCM 256-bit.

### Cara Kerja Keamanan

- Passphrase Anda diturunkan menjadi kunci 256-bit lewat **PBKDF2 (SHA-256, 210.000 iterasi)** bersama random salt 16 byte.
- Setiap enkripsi selalu memakai random IV 12 byte baru agar pesan yang sama tidak pernah menghasilkan ciphertext identik.
- Versi format, salt, IV, dan ciphertext terautentikasi digabung menjadi satu string Base64 yang praktis disalin dan didekripsi ulang.

### Cara Menggunakan

1. Pada mode **Enkripsi**, masukkan teks rahasia (atau klik **Contoh**) lalu isi passphrase Anda atau buat kunci acak.
2. Klik **Enkripsi Teks** untuk menghasilkan payload terenkode Base64, lalu salin atau unduh hasilnya.
3. Untuk membuka ciphertext, pindah ke mode **Dekripsi**, tempel ciphertext beserta passphrase yang persis sama, lalu klik **Dekripsi Teks**.

### Privasi

Seluruh proses derivasi kunci, enkripsi, dan dekripsi berjalan lokal di memori peramban melalui `crypto.subtle`. Kunci maupun teks Anda tidak pernah dikirim ke server.
