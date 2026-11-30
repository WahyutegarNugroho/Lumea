---
title: "UUID v4 Generator Guide"
description: "Generate cryptographically random RFC 4122 UUID v4 identifiers for databases, APIs, and distributed systems."
category: "dev"
toolId: "uuid-generator"
---
A Universally Unique Identifier (UUID) is a 128-bit identifier formatted as 32 hexadecimal digits. Version 4 UUIDs rely on cryptographic randomness so services can generate collision-free keys independently.

### Formatting Options

- **Uppercase (`A-F`)** converts hexadecimal letters cleanly when matching uppercase schema conventions.
- **Include Hyphens (`-`)** keeps standard `8-4-4-4-12` grouping, or turns hyphens off for compact 32-character tokens.
- **JSON Array** wraps the generated batch into valid JSON ready for mock fixtures or API request bodies.

### How to Use

1. Enter any quantity from `1` to `100` (or pick a quick preset like `5`, `10`, `25`, or `50`).
2. Toggle uppercase, hyphens, or JSON Array formatting as needed.
3. Click **Generate UUIDs** to refresh the batch, then copy all identifiers or download them as `.txt`.

### Privacy

All UUIDs are generated locally via `crypto.getRandomValues()` in browser memory. Nothing is sent or stored remotely.
