import { describe, it, expect } from 'vitest';
import {
  formatByteSize,
  formatJson,
  getJsonSample,
  inspectJson,
  minifyJson,
  sortJsonKeys,
} from './jsonFormatterUtils';

describe('jsonFormatterUtils', () => {
  it('inspects empty, valid, and invalid JSON accurately', () => {
    expect(inspectJson('')).toEqual({
      status: 'empty',
      lineCount: 0,
      byteSize: 0,
      charCount: 0,
    });

    const valid = inspectJson('{\n  "a": 1,\n  "b": [true]\n}');
    expect(valid.status).toBe('valid');
    if (valid.status === 'valid') {
      expect(valid.rootType).toBe('object');
      expect(valid.entryCount).toBe(2);
      expect(valid.lineCount).toBe(4);
    }

    const invalid = inspectJson('{\n  "a": }');
    expect(invalid.status).toBe('invalid');
    if (invalid.status === 'invalid') {
      expect(invalid.message.length).toBeGreaterThan(0);
      expect(invalid.line).toBe(2);
    }
  });

  it('formats with 2 spaces, 4 spaces, or tabs and minifies JSON', () => {
    const compact = '{"b":2,"a":{"z":1}}';
    expect(formatJson(compact, '2')).toBe('{\n  "b": 2,\n  "a": {\n    "z": 1\n  }\n}');
    expect(formatJson(compact, '4')).toBe('{\n    "b": 2,\n    "a": {\n        "z": 1\n    }\n}');
    expect(formatJson(compact, 'tab')).toBe('{\n\t"b": 2,\n\t"a": {\n\t\t"z": 1\n\t}\n}');
    expect(minifyJson('{\n  "a": 1,\n  "b": [ 2, 3 ]\n}')).toBe('{"a":1,"b":[2,3]}');
  });

  it('recursively sorts object keys without reordering arrays', () => {
    const input = '{"z":1,"a":{"d":4,"b":2},"list":[{"y":2,"x":1},{"b":1,"a":2}]}';
    const sorted = sortJsonKeys(input, '2');
    expect(sorted).toBe(
      JSON.stringify(
        {
          a: { b: 2, d: 4 },
          list: [
            { x: 1, y: 2 },
            { a: 2, b: 1 },
          ],
          z: 1,
        },
        null,
        2
      )
    );
  });

  it('formats byte sizes and provides valid localized JSON samples', () => {
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(2048)).toBe('2.0 KB');
    for (const lang of ['en', 'id', 'es']) {
      const sample = getJsonSample(lang);
      expect(() => JSON.parse(sample)).not.toThrow();
    }
  });
});
