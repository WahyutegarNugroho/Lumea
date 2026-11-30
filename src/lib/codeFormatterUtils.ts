import type { Plugin } from 'prettier';

export type CodeLanguage = 'babel' | 'html' | 'css';

export interface CodeMetrics {
  lineCount: number;
  charCount: number;
  byteSize: number;
}

export interface FormatCodeOptions {
  lang: CodeLanguage;
  tabWidth: 2 | 4;
  semi?: boolean;
  singleQuote?: boolean;
}

const UTF8_ENCODER = new TextEncoder();

function unwrapPlugin(mod: unknown): Plugin {
  if (mod && typeof mod === 'object' && 'default' in mod) {
    const withDefault = mod as { default?: Plugin };
    if (withDefault.default) return withDefault.default;
  }
  return mod as Plugin;
}

function isJsonDocument(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

/**
 * Computes line, character, and UTF-8 byte metrics for source text.
 */
export function getCodeMetrics(code: string): CodeMetrics {
  const charCount = code.length;
  return {
    lineCount: charCount === 0 ? 0 : code.split('\n').length,
    charCount,
    byteSize: UTF8_ENCODER.encode(code).length,
  };
}

/**
 * Selects the matching Prettier parser for the active language mode.
 */
export function resolvePrettierParser(
  lang: CodeLanguage,
  raw: string
): 'babel' | 'json' | 'html' | 'css' {
  if (lang === 'babel' && isJsonDocument(raw)) {
    return 'json';
  }
  return lang;
}

/**
 * Returns the file extension matching the active language mode and payload.
 */
export function getCodeFileExtension(lang: CodeLanguage, raw: string): string {
  const parser = resolvePrettierParser(lang, raw);
  if (parser === 'babel') return 'js';
  return parser;
}

/**
 * Formats JavaScript, JSON, HTML, or CSS/SCSS source code via Prettier standalone.
 */
export async function formatCodeWithPrettier(
  code: string,
  options: FormatCodeOptions
): Promise<string> {
  const [{ format }, babelMod, estreeMod, htmlMod, postcssMod] = await Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/babel'),
    import('prettier/plugins/estree'),
    import('prettier/plugins/html'),
    import('prettier/plugins/postcss'),
  ]);

  const plugins: Plugin[] = [
    unwrapPlugin(babelMod),
    unwrapPlugin(estreeMod),
    unwrapPlugin(htmlMod),
    unwrapPlugin(postcssMod),
  ];

  const parser = resolvePrettierParser(options.lang, code);

  return format(code, {
    parser,
    plugins,
    tabWidth: options.tabWidth,
    semi: options.semi ?? true,
    singleQuote: options.singleQuote ?? true,
  });
}

/**
 * Returns messy sample code for each supported language so users can test formatting immediately.
 */
export function getCodeSample(lang: CodeLanguage): string {
  if (lang === 'html') {
    return `<section class="panel"><header><h2>Lumea</h2><button type="button" onclick="save()">Save</button></header><p>Client-side workspace utilities.</p></section>`;
  }
  if (lang === 'css') {
    return `.toolbar{display:flex;align-items:center;gap:12px;padding:16px 20px;border-radius:16px}.toolbar button:hover{opacity:0.9}`;
  }
  return `function summarizeItems(items){const active=items.filter(item=>item.enabled);return{count:active.length,names:active.map(x=>x.title)}}`;
}
