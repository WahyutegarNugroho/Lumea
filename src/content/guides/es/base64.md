---
title: "Guía de Codificador y Decodificador Base64"
description: "Codifica o decodifica cadenas Base64 estándar y URL-safe con soporte UTF-8 completo en tu navegador."
category: "dev"
toolId: "base64"
---
Base64 transforma texto UTF-8 o datos binarios en caracteres ASCII para transmitir contenido de forma segura en URLs, campos JSON o cabeceras HTTP.

### Cómo Usarlo

1. Escribe o pega texto normal en **Texto Normal** para obtener su versión Base64 al instante, o pulsa **Ejemplo**.
2. Pega una cadena Base64 en **Codificado en Base64** para decodificarla al momento con detección automática de errores.
3. Activa **Base64 URL-Safe** si necesitas `-` y `_` en lugar de `+` y `/` sin relleno `=` para tokens JWT o consultas web.

### Usos Comunes

- Incrustar data URIs de iconos o SVG dentro de HTML y CSS
- Codificar credenciales o tokens UTF-8 en peticiones de API
- Guardar configuraciones multilínea dentro de estructuras JSON

### Privacidad

Todas las conversiones ocurren en la memoria de tu navegador sin enviar información a servidores externos.
