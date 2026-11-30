import { describe, expect, it } from 'vitest';
import { generateLoremIpsum, parseLoremAmount } from './loremIpsumUtils';

describe('loremIpsumUtils', () => {
  it('validates amount bounds per unit cleanly', () => {
    expect(parseLoremAmount('3', 'paragraphs')).toBe(3);
    expect(parseLoremAmount('', 'paragraphs')).toBeNull();
    expect(parseLoremAmount('0', 'sentences')).toBeNull();
    expect(parseLoremAmount('51', 'paragraphs')).toBeNull();
    expect(parseLoremAmount('350', 'words')).toBe(350);
    expect(parseLoremAmount('501', 'words')).toBeNull();
  });

  it('generates exact sentence counts without double periods', () => {
    const output = generateLoremIpsum({ amount: 30, unit: 'sentences', startWithClassic: true });
    expect(output).not.toContain('..');
    expect(output.startsWith('Lorem ipsum dolor sit amet')).toBe(true);
    expect(output.split('. ').length).toBe(30);
  });

  it('generates exact word counts above one-paragraph pool size', () => {
    const output = generateLoremIpsum({ amount: 260, unit: 'words', startWithClassic: true });
    const count = output.replace(/\.$/, '').split(/\s+/).length;
    expect(count).toBe(260);
  });

  it('varies paragraphs across a block and supports <p> HTML wrapping', () => {
    const plain = generateLoremIpsum({ amount: 3, unit: 'paragraphs', startWithClassic: true });
    const blocks = plain.split('\n\n');
    expect(blocks.length).toBe(3);
    expect(blocks[0]).not.toBe(blocks[1]);

    const html = generateLoremIpsum({
      amount: 2,
      unit: 'paragraphs',
      startWithClassic: false,
      wrapHtml: true,
    });
    expect(html.split('\n').every((line) => line.startsWith('<p>') && line.endsWith('</p>'))).toBe(
      true
    );
  });
});
