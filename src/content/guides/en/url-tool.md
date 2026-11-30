---
title: "URL Encoder Decoder Guide"
description: "Encode and decode URLs or query parameters locally using standard percent-encoding."
category: "dev"
toolId: "url-tool"
---
Percent-encoding converts spaces, symbols, and non-ASCII text into ASCII tokens so links and query values travel reliably across browsers and APIs.

### Component vs Full URL Mode

- **Component (`encodeURIComponent`)** encodes reserved URL separators (`/`, `?`, `&`, `=`, `:`) and is the right choice when preparing individual query values or redirect targets.
- **Full URL (`encodeURI`)** preserves protocol, domain, and path delimiters while encoding spaces and Unicode characters across a complete link.
- Enable **Treat + as space** when decoding `application/x-www-form-urlencoded` query strings where spaces were written as `+`.

### How to Use

1. Choose **Component** or **Full URL**, or click **Sample** to load a query string example.
2. Type or paste plain text on the left to generate percent-encoded output on the right, or paste encoded links on the right to decode immediately.
3. Click **Copy Decoded** or **Copy Encoded** once the output updates.

### Privacy

All URL parsing, encoding, and decoding run purely inside your browser memory. Nothing leaves your device.
