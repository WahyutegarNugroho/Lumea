---
title: "Generación de Contraseñas Criptográficamente Seguras"
description: "Por qué Web Crypto API sin sesgo de módulo garantiza contraseñas verdaderamente impredecibles."
category: "dev"
toolId: "password-generator"
---
La seguridad de una contraseña depende de su impredecibilidad. Usar `Math.random()` genera valores predecibles que no son aptos para claves ni credenciales.

### Aleatoriedad con Web Crypto API

Lumea utiliza `crypto.getRandomValues()` mediante muestreo por rechazo (*rejection sampling*) para eliminar cualquier sesgo de módulo y asegurar distribución uniforme. Además, cada grupo de caracteres activo se incluye al menos una vez antes del mezclado criptográfico.

### Entropía Real en Tiempo Real

La barra de seguridad calcula los **bits de entropía** reales según la longitud y el tamaño del conjunto de caracteres. Se recomienda usar **16 o más caracteres** combinando letras, números y símbolos, y excluir caracteres similares (`0`, `O`, `o`, `1`, `l`, `I`) cuando debas copiarlos visualmente.

### Privacidad

Toda la generación ocurre localmente en la memoria de tu navegador sin registros ni envíos a servidores.
