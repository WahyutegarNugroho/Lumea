---
title: "Guía del Generador de UUID v4"
description: "Genera identificadores UUID v4 RFC 4122 aleatorios para bases de datos, APIs y sistemas distribuidos."
category: "dev"
toolId: "uuid-generator"
---
Un Identificador Único Universal (UUID) es un número de 128 bits representado por 32 dígitos hexadecimales. Los UUID versión 4 emplean aleatoriedad criptográfica para crear claves únicas sin servidor central.

### Opciones de Formato

- **Mayúsculas (`A-F`)** convierte los caracteres hexadecimales a mayúsculas cuando tu esquema lo requiere.
- **Incluir Guiones (`-`)** conserva el estándar `8-4-4-4-12`, o desactívalo para obtener tokens compactos de 32 caracteres.
- **Array JSON** agrupa el lote generado en un array JSON listo para datos de prueba o APIs.

### Cómo Usarlo

1. Elige entre `1` y `100` identificadores (o usa los botones rápidos `1`, `5`, `10`, `25`, `50`).
2. Ajusta mayúsculas, guiones o Array JSON según tu flujo.
3. Pulsa **Generar UUIDs** y copia todo el lote o descárgalo como `.txt`.

### Privacidad

Todos los UUIDs se generan localmente mediante `crypto.getRandomValues()` en tu navegador sin envíos externos.
