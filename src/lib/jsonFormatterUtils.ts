export type IndentOption = '2' | '4' | 'tab';

export type JsonRootType = 'object' | 'array' | 'primitive';

export interface JsonInspectionEmpty {
  status: 'empty';
  lineCount: number;
  byteSize: number;
  charCount: number;
}

export interface JsonInspectionValid {
  status: 'valid';
  lineCount: number;
  byteSize: number;
  charCount: number;
  rootType: JsonRootType;
  entryCount: number;
}

export interface JsonInspectionInvalid {
  status: 'invalid';
  lineCount: number;
  byteSize: number;
  charCount: number;
  message: string;
  line?: number;
  column?: number;
}

export type JsonInspection =
  | JsonInspectionEmpty
  | JsonInspectionValid
  | JsonInspectionInvalid;

const UTF8_ENCODER = new TextEncoder();

function resolveIndent(indent: IndentOption): string | number {
  if (indent === 'tab') return '\t';
  return indent === '4' ? 4 : 2;
}

function getLineAndColumnFromOffset(
  text: string,
  offset: number
): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const slice = text.slice(0, safeOffset);
  const lines = slice.split('\n');
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

function findJsonErrorOffset(raw: string): number | undefined {
  let pos = 0;
  const len = raw.length;

  const skipWs = () => {
    while (pos < len && (raw[pos] === ' ' || raw[pos] === '\t' || raw[pos] === '\n' || raw[pos] === '\r')) {
      pos++;
    }
  };

  const parseString = (): boolean => {
    if (raw[pos] !== '"') return false;
    pos++;
    while (pos < len) {
      const ch = raw.charCodeAt(pos);
      if (ch === 0x22) {
        pos++;
        return true;
      }
      if (ch === 0x5c) {
        pos++;
        if (pos >= len) return false;
        const esc = raw[pos];
        if (!'"\\/bfnrtu'.includes(esc)) return false;
        if (esc === 'u') {
          if (pos + 4 >= len || !/^[0-9a-fA-F]{4}$/.test(raw.slice(pos + 1, pos + 5))) {
            return false;
          }
          pos += 4;
        }
        pos++;
        continue;
      }
      if (ch < 0x20) return false;
      pos++;
    }
    return false;
  };

  const parseNumber = (): boolean => {
    const slice = raw.slice(pos);
    const match = slice.match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (!match) return false;
    pos += match[0].length;
    return true;
  };

  const parseValue = (): boolean => {
    skipWs();
    if (pos >= len) return false;
    const ch = raw[pos];
    if (ch === '"') return parseString();
    if (ch === '{') return parseObject();
    if (ch === '[') return parseArray();
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();
    for (const kw of ['true', 'false', 'null'] as const) {
      if (raw.startsWith(kw, pos)) {
        pos += kw.length;
        return true;
      }
    }
    return false;
  };

  const parseObject = (): boolean => {
    pos++; // '{'
    skipWs();
    if (raw[pos] === '}') {
      pos++;
      return true;
    }
    while (pos < len) {
      skipWs();
      if (!parseString()) return false;
      skipWs();
      if (raw[pos] !== ':') return false;
      pos++;
      if (!parseValue()) return false;
      skipWs();
      if (raw[pos] === '}') {
        pos++;
        return true;
      }
      if (raw[pos] !== ',') return false;
      pos++;
    }
    return false;
  };

  const parseArray = (): boolean => {
    pos++; // '['
    skipWs();
    if (raw[pos] === ']') {
      pos++;
      return true;
    }
    while (pos < len) {
      if (!parseValue()) return false;
      skipWs();
      if (raw[pos] === ']') {
        pos++;
        return true;
      }
      if (raw[pos] !== ',') return false;
      pos++;
    }
    return false;
  };

  if (!parseValue()) return pos;
  skipWs();
  if (pos < len) return pos;
  return undefined;
}

function extractSyntaxErrorLocation(
  raw: string,
  message: string
): { line?: number; column?: number } {
  const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColMatch) {
    return {
      line: Number(lineColMatch[1]),
      column: Number(lineColMatch[2]),
    };
  }

  const posMatch = message.match(/position\s+(\d+)/i);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    if (Number.isFinite(pos)) {
      return getLineAndColumnFromOffset(raw, pos);
    }
  }

  const fallbackOffset = findJsonErrorOffset(raw);
  if (fallbackOffset !== undefined) {
    return getLineAndColumnFromOffset(raw, fallbackOffset);
  }

  return {};
}

function sortObjectRecursively(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectRecursively);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = sortObjectRecursively(record[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Inspects a raw JSON string for validity, structure, and size metrics.
 */
export function inspectJson(raw: string): JsonInspection {
  const charCount = raw.length;
  const byteSize = UTF8_ENCODER.encode(raw).length;
  const lineCount = charCount === 0 ? 0 : raw.split('\n').length;

  if (!raw.trim()) {
    return {
      status: 'empty',
      lineCount,
      byteSize,
      charCount,
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    let rootType: JsonRootType = 'primitive';
    let entryCount = 0;

    if (Array.isArray(parsed)) {
      rootType = 'array';
      entryCount = parsed.length;
    } else if (parsed !== null && typeof parsed === 'object') {
      rootType = 'object';
      entryCount = Object.keys(parsed as Record<string, unknown>).length;
    }

    return {
      status: 'valid',
      lineCount,
      byteSize,
      charCount,
      rootType,
      entryCount,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const { line, column } = extractSyntaxErrorLocation(raw, message);
    return {
      status: 'invalid',
      lineCount,
      byteSize,
      charCount,
      message,
      line,
      column,
    };
  }
}

/**
 * Parses and pretty-prints valid JSON using the selected indentation.
 */
export function formatJson(raw: string, indent: IndentOption = '2'): string {
  const parsed: unknown = JSON.parse(raw);
  return JSON.stringify(parsed, null, resolveIndent(indent));
}

/**
 * Parses and minifies valid JSON by stripping unnecessary whitespace.
 */
export function minifyJson(raw: string): string {
  const parsed: unknown = JSON.parse(raw);
  return JSON.stringify(parsed);
}

/**
 * Parses valid JSON, recursively sorts object keys alphabetically, and formats it.
 */
export function sortJsonKeys(raw: string, indent: IndentOption = '2'): string {
  const parsed: unknown = JSON.parse(raw);
  const sorted = sortObjectRecursively(parsed);
  return JSON.stringify(sorted, null, resolveIndent(indent));
}

/**
 * Formats byte counts into readable B, KB, or MB units.
 */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Returns a realistic, localized JSON workspace sample payload.
 */
export function getJsonSample(lang: string): string {
  if (lang === 'id') {
    return JSON.stringify(
      {
        aplikasi: 'Lumea',
        kategori: 'Alat Pengembang',
        pemrosesanLokal: true,
        konfigurasi: {
          tema: 'otomatis',
          bahasa: ['id', 'en', 'es'],
          indentasiBawaan: 2,
        },
        fiturAktif: ['format', 'kecilkan', 'urutkan-key', 'validasi'],
        batasUkuranMB: null,
      },
      null,
      2
    );
  }

  if (lang === 'es') {
    return JSON.stringify(
      {
        aplicacion: 'Lumea',
        categoria: 'Herramientas Dev',
        procesamientoLocal: true,
        configuracion: {
          tema: 'automatico',
          idiomas: ['es', 'en', 'id'],
          sangriaPredeterminada: 2,
        },
        funciones: ['formatear', 'minificar', 'ordenar-claves', 'validar'],
        limiteServidorMB: null,
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      app: 'Lumea',
      category: 'Developer Tools',
      localProcessing: true,
      preferences: {
        theme: 'system',
        locales: ['en', 'id', 'es'],
        defaultIndent: 2,
      },
      capabilities: ['format', 'minify', 'sort-keys', 'validate'],
      serverUploadMB: null,
    },
    null,
    2
  );
}
