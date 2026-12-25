import { describe, expect, it } from 'vitest';
import {
  applyHomography,
  computeHomography,
  distance,
  GeometryError,
  invertHomography,
  type Pt,
} from './homography';

describe('homography', () => {
  const square: Pt[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it('4점을 정확히 목적지로 보낸다', () => {
    const dst: Pt[] = [
      { x: 100, y: 80 },
      { x: 420, y: 120 },
      { x: 400, y: 390 },
      { x: 60, y: 360 },
    ];
    const H = computeHomography(square, dst);
    for (let i = 0; i < 4; i++) {
      const mapped = applyHomography(H, square[i]!);
      expect(mapped).not.toBeNull();
      expect(mapped!.x).toBeCloseTo(dst[i]!.x, 6);
      expect(mapped!.y).toBeCloseTo(dst[i]!.y, 6);
    }
  });

  it('역변환으로 왕복하면 원래 점이 된다', () => {
    const dst: Pt[] = [
      { x: 120, y: 70 },
      { x: 1290, y: 110 },
      { x: 1350, y: 1040 },
      { x: 70, y: 1000 },
    ];
    const H = computeHomography(square, dst);
    const Hinv = invertHomography(H);
    const p = { x: 3.25, y: 7.5 };
    const forward = applyHomography(H, p)!;
    const back = applyHomography(Hinv, forward)!;
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  it('점이 겹치면 GeometryError', () => {
    const degenerate: Pt[] = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(() => computeHomography(degenerate, square)).toThrow(GeometryError);
  });

  it('점이 일직선이면 GeometryError', () => {
    const line: Pt[] = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 15, y: 0 },
    ];
    expect(() => computeHomography(line, square)).toThrow(GeometryError);
  });

  it('w가 0이 되는 점은 null', () => {
    const H = computeHomography(square, square);
    // H = identity 이므로 w=1. w=0이 되는 가상 행렬을 직접 만든다.
    const singular = [1, 0, 0, 0, 1, 0, 1, 0, -5] as const;
    expect(applyHomography(singular, { x: 5, y: 0 })).toBeNull();
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(applyHomography(H, { x: 2, y: 3 })!.x).toBeCloseTo(2);
  });
});
