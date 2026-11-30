import { describe, expect, it } from 'vitest';
import {
  computeCropDragUpdate,
  computeCropPixelRect,
  fitCenteredCropForAspect,
  nudgeCropBox,
} from './imageCropperUtils';

describe('imageCropperUtils', () => {
  it('computes centered crop box matching target pixel aspect ratio', () => {
    // 1000x500 image (containerAspect = 2.0), target 1:1 square
    const box = fitCenteredCropForAspect(2, '1:1');
    const pixelRatio = (box.width * 1000) / (box.height * 500);
    expect(pixelRatio).toBeCloseTo(1, 2);
    expect(box.x + box.width / 2).toBeCloseTo(50, 2);
    expect(box.y + box.height / 2).toBeCloseTo(50, 2);
  });

  it('keeps opposite anchor corner stationary when dragging NW handle with locked aspect ratio', () => {
    const prev = { x: 20, y: 20, width: 60, height: 60 };
    const anchorRight = prev.x + prev.width;
    const anchorBottom = prev.y + prev.height;

    const updated = computeCropDragUpdate({
      prev,
      dragType: 'nw',
      pointerPct: { x: 40, y: 35 },
      moveOffsetPct: { x: 0, y: 0 },
      targetAspect: 1,
      containerAspect: 1,
    });

    expect(updated.x + updated.width).toBeCloseTo(anchorRight, 4);
    expect(updated.y + updated.height).toBeCloseTo(anchorBottom, 4);
    expect(updated.width).toBeCloseTo(updated.height, 4);
  });

  it('clamps move operations safely inside 0-100 bounds', () => {
    const moved = computeCropDragUpdate({
      prev: { x: 10, y: 10, width: 50, height: 50 },
      dragType: 'move',
      pointerPct: { x: 95, y: 95 },
      moveOffsetPct: { x: 10, y: 10 },
      targetAspect: null,
      containerAspect: 1,
    });

    expect(moved.x).toBe(50);
    expect(moved.y).toBe(50);
    expect(moved.width).toBe(50);
  });

  it('nudges crop frame safely with keyboard delta and computes clamped pixel rects', () => {
    const nudged = nudgeCropBox({ x: 2, y: 2, width: 80, height: 80 }, -10, 5);
    expect(nudged.x).toBe(0);
    expect(nudged.y).toBe(7);

    const px = computeCropPixelRect({ x: 10, y: 25, width: 50, height: 50 }, 1000, 800);
    expect(px).toEqual({ sx: 100, sy: 200, sw: 500, sh: 400 });
  });
});
