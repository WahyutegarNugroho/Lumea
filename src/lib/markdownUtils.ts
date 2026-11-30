export type MarkdownSnippetAction = 'bold' | 'italic' | 'heading' | 'list' | 'code' | 'link';

export function getDefaultMarkdownSample(lang: string): string {
  if (lang === 'id') {
    return `# Selamat Datang di Lumea Markdown

Tulis, sunting, dan pratinjau dokumen **Markdown** secara langsung di browser Anda.

### Fitur Utama
* **Pratinjau Instan** tanpa latensi saat Anda mengetik
* **Sanitasi Otomatis** dengan DOMPurify untuk tampilan HTML yang aman
* **Pemrosesan Lokal**, teks Anda tidak pernah dikirim ke server

> "Kesederhanaan adalah kecanggihan yang hakiki."

\`\`\`javascript
function sapa() {
  console.log("Halo, dunia!");
}
\`\`\`
`;
  }

  if (lang === 'es') {
    return `# Bienvenido a Lumea Markdown

Escribe, edita y previsualiza documentos **Markdown** al instante en tu navegador.

### Funciones Principales
* **Vista Previa Instantánea** mientras escribes
* **Saneamiento en Tiempo Real** con DOMPurify para HTML seguro
* **Procesamiento Local**, tus datos nunca salen de tu dispositivo

> "La simplicidad es la máxima sofisticación."

\`\`\`javascript
function saludar() {
  console.log("¡Hola, mundo!");
}
\`\`\`
`;
  }

  return `# Welcome to Lumea Markdown Studio

Write, edit, and preview **Markdown** documents in real time directly in your browser.

### Features
* **Zero-Latency** live rendering as you type
* **Automatic Sanitization** via DOMPurify for safe HTML preview
* **Local Processing**, your text never leaves your device

> "Simplicity is the ultimate sophistication."

\`\`\`javascript
function greet() {
  console.log("Hello, world!");
}
\`\`\`
`;
}

export interface SnippetEditResult {
  nextText: string;
  cursorStart: number;
  cursorEnd: number;
}

/**
 * Inserts or wraps Markdown formatting cleanly around the current textarea selection.
 */
export function applyMarkdownSnippet(
  text: string,
  selStart: number,
  selEnd: number,
  action: MarkdownSnippetAction
): SnippetEditResult {
  const before = text.slice(0, selStart);
  const selected = text.slice(selStart, selEnd);
  const after = text.slice(selEnd);

  const wrap = (prefix: string, suffix: string, placeholder: string): SnippetEditResult => {
    const inner = selected || placeholder;
    const nextText = `${before}${prefix}${inner}${suffix}${after}`;
    const start = selStart + prefix.length;
    return { nextText, cursorStart: start, cursorEnd: start + inner.length };
  };

  switch (action) {
    case 'bold':
      return wrap('**', '**', 'bold');
    case 'italic':
      return wrap('*', '*', 'italic');
    case 'code':
      return wrap('`', '`', 'code');
    case 'link': {
      const label = selected || 'link text';
      const insertion = `[${label}](https://example.com)`;
      return {
        nextText: `${before}${insertion}${after}`,
        cursorStart: selStart + 1,
        cursorEnd: selStart + 1 + label.length,
      };
    }
    case 'heading': {
      const linePrefix = before.length === 0 || before.endsWith('\n') ? '' : '\n';
      const inner = selected || 'Heading';
      const prefix = `${linePrefix}## `;
      return {
        nextText: `${before}${prefix}${inner}${after}`,
        cursorStart: selStart + prefix.length,
        cursorEnd: selStart + prefix.length + inner.length,
      };
    }
    case 'list': {
      const linePrefix = before.length === 0 || before.endsWith('\n') ? '' : '\n';
      const inner = selected || 'List item';
      const prefix = `${linePrefix}* `;
      return {
        nextText: `${before}${prefix}${inner}${after}`,
        cursorStart: selStart + prefix.length,
        cursorEnd: selStart + prefix.length + inner.length,
      };
    }
  }
}
