import { describe, it, expect } from 'vitest';
import {
  clampUuidQuantity,
  generateUuidBatch,
  generateUuidV4,
} from './uuidGeneratorUtils';

describe('uuidGeneratorUtils', () => {
  it('generates valid RFC 4122 v4 UUIDs across casing and hyphen modes', () => {
    const lowerHyphen = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const upperCompact = /^[0-9A-F]{12}4[0-9A-F]{3}[89AB][0-9A-F]{15}$/;

    for (let i = 0; i < 15; i++) {
      expect(generateUuidV4()).toMatch(lowerHyphen);
      expect(generateUuidV4({ uppercase: true, hyphens: false })).toMatch(upperCompact);
    }
  });

  it('clamps batch quantity cleanly and supports newline or JSON array output', () => {
    expect(clampUuidQuantity(99999)).toBe(100);
    expect(clampUuidQuantity(-5)).toBe(1);

    const linesResult = generateUuidBatch({
      quantity: 3,
      uppercase: false,
      hyphens: true,
      asJson: false,
    });
    expect(linesResult.clampedQuantity).toBe(3);
    expect(linesResult.uuids).toHaveLength(3);
    expect(linesResult.formatted.split('\n')).toHaveLength(3);

    const jsonResult = generateUuidBatch({
      quantity: 2,
      uppercase: true,
      hyphens: false,
      asJson: true,
    });
    expect(JSON.parse(jsonResult.formatted)).toEqual(jsonResult.uuids);
  });
});
