---
title: "Generating Cryptographically Secure Passwords"
description: "Why Web Crypto randomness and unbiased sampling matter for strong, unpredictable passwords."
category: "dev"
toolId: "password-generator"
---
Strong passwords rely on unpredictability. A password that looks random to a person can still be weak if a website picks characters with `Math.random()`.

### Why Web Crypto API Matters

Lumea uses `crypto.getRandomValues()` from the browser **Web Crypto API** paired with rejection sampling so every enabled character has an equal probability with zero modulo bias. Every password also guarantees at least one character from each enabled set before cryptographic shuffling.

### Live Entropy Calculation

Password strength is measured in entropy bits using length and active character pool size. Aim for **16 or more characters** combining uppercase letters, lowercase letters, digits, and symbols (typically 96+ bits of entropy). You can also hide ambiguous lookalike characters (`0`, `O`, `o`, `1`, `l`, `I`) when reading passwords aloud or typing manually.

### Privacy

All randomness generation runs purely inside your browser memory. Passwords are never logged, transmitted, or stored by Lumea.
