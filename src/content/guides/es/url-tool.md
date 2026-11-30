---
title: "Guía de Codificador y Decodificador URL"
description: "Codifica y decodifica URLs completas o parámetros de consulta localmente en tu navegador."
category: "dev"
toolId: "url-tool"
---
La codificación porcentual convierte espacios, símbolos y texto Unicode en secuencias `%XX` seguras para enlaces y peticiones web.

### Modo Componente vs URL Completa

- **Componente (`encodeURIComponent`)** codifica separadores (`/`, `?`, `&`, `=`, `:`), ideal para valores individuales en parámetros de consulta o URLs de redirección.
- **URL Completa (`encodeURI`)** conserva el protocolo y las rutas mientras codifica espacios y caracteres especiales en todo el enlace.
- Activa **Tratar + como espacio** al decodificar consultas de formularios (`x-www-form-urlencoded`) donde `+` representa un espacio.

### Cómo Usarlo

1. Elige **Componente** o **URL Completa**, o pulsa **Ejemplo** para cargar una URL de prueba.
2. Escribe o pega texto normal a la izquierda para codificarlo al instante, o pega una URL codificada a la derecha para decodificarla.
3. Pulsa **Copiar URL Normal** o **Copiar URL Codificada** para copiar el resultado.

### Privacidad

Todo el procesamiento ocurre localmente en la memoria de tu navegador sin enviar enlaces a ningún servidor.
