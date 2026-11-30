---
title: "AES Encrypt and Decrypt Guide"
description: "Encrypt and decrypt sensitive text locally in your browser using 256-bit AES-GCM and PBKDF2 key derivation."
category: "dev"
toolId: "aes-crypto"
---
Protect private notes, tokens, or configuration secrets right inside your browser using authenticated 256-bit AES-GCM encryption.

### How Encryption Works

- Your passphrase is converted into a 256-bit cryptographic key using **PBKDF2 (SHA-256, 210,000 iterations)** paired with a fresh random 16-byte salt.
- Every encryption generates a unique 12-byte random IV so encrypting the same message twice never produces identical ciphertext.
- The version, salt, IV, and authenticated ciphertext are packed into a single portable Base64 string.

### How to Use

1. Stay on **Encrypt**, enter your secret text (or click **Sample**), and type a passphrase (or generate a random key).
2. Click **Encrypt Text** to produce the portable Base64 ciphertext, then copy or download it.
3. To unlock ciphertext later, switch to **Decrypt**, paste the encrypted payload, enter the exact same passphrase, and click **Decrypt Text**.

### Privacy

All key derivation, encryption, and decryption run purely in browser RAM via `crypto.subtle`. Neither your text nor your passphrase leaves your device.
