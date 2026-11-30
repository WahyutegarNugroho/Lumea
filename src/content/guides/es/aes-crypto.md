---
title: "Guía de Cifrado y Descifrado AES"
description: "Cifra y descifra texto confidencial localmente en tu navegador usando AES-GCM de 256 bits y PBKDF2."
category: "dev"
toolId: "aes-crypto"
---
Protege notas privadas, tokens o claves de configuración directamente en tu navegador mediante cifrado autenticado AES-GCM de 256 bits.

### Cómo Funciona el Cifrado

- Tu clave secreta se transforma en una llave de 256 bits con **PBKDF2 (SHA-256, 210 000 iteraciones)** y una sal aleatoria de 16 bytes.
- Cada cifrado genera un vector de inicialización (IV) aleatorio de 12 bytes para evitar salidas repetidas.
- La versión, la sal, el IV y el texto cifrado se empaquetan en una cadena Base64 portátil fácil de copiar y descifrar después.

### Cómo Usarlo

1. En **Cifrar**, escribe el texto o pulsa **Ejemplo**, e introduce tu contraseña secreta (o genera una clave aleatoria).
2. Pulsa **Cifrar Texto** para obtener el texto cifrado en Base64 y cópialo o descárgalo.
3. Para recuperar el mensaje original, cambia a **Descifrar**, pega el texto cifrado, introduce la misma contraseña y pulsa **Descifrar Texto**.

### Privacidad

Todo el cifrado, derivación de claves y descifrado se ejecuta localmente en la memoria de tu navegador mediante `crypto.subtle`.
