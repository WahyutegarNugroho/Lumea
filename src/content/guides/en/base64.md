---
title: "Base64 Encoder Decoder Guide"
description: "Encode or decode standard and URL-safe Base64 UTF-8 strings directly inside your browser."
category: "dev"
toolId: "base64"
---
Base64 encodes UTF-8 text or binary bytes into ASCII characters so structured payloads can travel safely through URLs, JSON fields, and HTTP headers.

### How to Use

1. Type or paste plain UTF-8 text in **Normal Text** to generate Base64 on the right, or click **Sample** to load an example.
2. Paste an existing Base64 string in **Base64 Encoded** to decode it back into readable text right away.
3. Toggle **URL-Safe Base64** whenever you need `-` and `_` instead of `+` and `/` without `=` padding (such as JWT segments or query parameters).

### Common Uses

- Embedding small SVG or image data URIs inside HTML and CSS
- Sending UTF-8 tokens or credentials safely across API headers
- Encoding multi-line configuration snippets inside JSON payloads

### Privacy

All encoding and decoding happen inside your browser memory. Nothing is ever sent to a server.
