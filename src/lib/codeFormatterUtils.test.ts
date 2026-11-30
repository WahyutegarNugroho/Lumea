import { describe, it, expect } from 'vitest';
import {
  formatCodeWithPrettier,
  getCodeFileExtension,
  getCodeMetrics,
  getCodeSample,
  resolvePrettierParser,
} from './codeFormatterUtils';

describe('codeFormatterUtils', () => {
  it('computes accurate metrics and resolves parsers and extensions', () => {
    expect(getCodeMetrics('')).toEqual({ lineCount: 0, charCount: 0, byteSize: 0 });
    expect(getCodeMetrics('const a = 1;\nconst b = 2;')).toEqual({
      lineCount: 2,
      charCount: 25,
      byteSize: 25,
    });

    expect(resolvePrettierParser('babel', 'const x=1')).toBe('babel');
    expect(resolvePrettierParser('babel', '{"ok":true}')).toBe('json');
    expect(resolvePrettierParser('html', '<div/>')).toBe('html');
    expect(resolvePrettierParser('css', 'a{color:red}')).toBe('css');

    expect(getCodeFileExtension('babel', 'const x=1')).toBe('js');
    expect(getCodeFileExtension('babel', '{"ok":true}')).toBe('json');
    expect(getCodeFileExtension('html', '<p>x</p>')).toBe('html');
    expect(getCodeFileExtension('css', 'a{color:red}')).toBe('css');
  });

  it('formats JavaScript, JSON, HTML, and CSS cleanly with Prettier', async () => {
    const js = await formatCodeWithPrettier('function f(x){return x+1}', {
      lang: 'babel',
      tabWidth: 2,
    });
    expect(js.trim()).toBe('function f(x) {\n  return x + 1;\n}');

    const json = await formatCodeWithPrettier('{"b":2,"a":[1,2]}', {
      lang: 'babel',
      tabWidth: 2,
    });
    expect(json.trim()).toBe('{ "b": 2, "a": [1, 2] }');

    const html = await formatCodeWithPrettier('<div   class="a"><span>Hi</span></div>', {
      lang: 'html',
      tabWidth: 2,
    });
    expect(html.trim()).toBe('<div class="a"><span>Hi</span></div>');

    const css = await formatCodeWithPrettier('.card{padding:8px;color:red}', {
      lang: 'css',
      tabWidth: 4,
    });
    expect(css.trim()).toBe('.card {\n    padding: 8px;\n    color: red;\n}');
  });

  it('provides non-empty starter samples for every supported language', () => {
    expect(getCodeSample('babel')).toContain('function');
    expect(getCodeSample('html')).toContain('<section');
    expect(getCodeSample('css')).toContain('.toolbar');
  });
});
