import { describe, expect, it } from 'vitest';
import { applyHomography, computeHomography, GeometryError, roundPt, type Pt } from './homography';
import {
  applyFineAdjust,
  CARD_LONG_MM,
  CARD_SHORT_MM,
  detectCardOrientation,
  isPlausibleMeasurement,
  localScaleMmPerPx,
  manualInputGuidance,
  measureFootFromQuad,
  measureFromManual,
  plausibilityWarnings,
  validateCardQuad,
  type CardQuad,
  type FootLandmarks,
} from './measure';

/**
 * 합성 장면: 평면(mm) 위에 카드를 놓고, 그 평면을 사영 변환으로 '사진(px)'에 옮긴다.
 * 픽셀 좌표는 정수로 반올림(= 손가락으로 찍은 점의 ±0.5px 오차를 흉내)한 뒤 측정 모듈에 넣는다.
 */
const PLANE_W = 520;
const PLANE_H = 420;
// 카드는 발 옆(발볼 안쪽 옆)에 바짝 놓는다 — 실제 사용 안내와 같은 배치.
const CARD_ORIGIN = { x: 60, y: 250 };

const TRUTH = {
  heel: { x: 230, y: 120 },
  toe: { x: 232, y: 388 },
  ballInner: { x: 180, y: 298 },
  ballOuter: { x: 284, y: 298 },
};
const TRUTH_LENGTH = Math.hypot(TRUTH.toe.x - TRUTH.heel.x, TRUTH.toe.y - TRUTH.heel.y); // 268.007mm
const TRUTH_WIDTH = Math.abs(TRUTH.ballOuter.x - TRUTH.ballInner.x); // 104mm

function buildScene(imageQuad: Pt[], cardPortrait = false, round = true) {
  const planeCorners: Pt[] = [
    { x: 0, y: 0 },
    { x: PLANE_W, y: 0 },
    { x: PLANE_W, y: PLANE_H },
    { x: 0, y: PLANE_H },
  ];
  const planeToImage = computeHomography(planeCorners, imageQuad);
  const p = (x: number, y: number): Pt => {
    const q = applyHomography(planeToImage, { x, y });
    if (!q) throw new Error('투영 실패');
    return round ? roundPt(q) : q;
  };

  const cw = cardPortrait ? CARD_SHORT_MM : CARD_LONG_MM;
  const ch = cardPortrait ? CARD_LONG_MM : CARD_SHORT_MM;
  const card: CardQuad = {
    tl: p(CARD_ORIGIN.x, CARD_ORIGIN.y),
    tr: p(CARD_ORIGIN.x + cw, CARD_ORIGIN.y),
    br: p(CARD_ORIGIN.x + cw, CARD_ORIGIN.y + ch),
    bl: p(CARD_ORIGIN.x, CARD_ORIGIN.y + ch),
  };
  const landmarks: FootLandmarks = {
    heel: p(TRUTH.heel.x, TRUTH.heel.y),
    toe: p(TRUTH.toe.x, TRUTH.toe.y),
    ballInner: p(TRUTH.ballInner.x, TRUTH.ballInner.y),
    ballOuter: p(TRUTH.ballOuter.x, TRUTH.ballOuter.y),
  };
  return { card, landmarks };
}

const SCENES: Record<string, Pt[]> = {
  // 평면 520×420mm → 1400×1100px 사진(약 2.5 px/mm), 살짝 기울인 사다리꼴
  mildPerspective: [
    { x: 120, y: 70 },
    { x: 1290, y: 120 },
    { x: 1340, y: 1010 },
    { x: 70, y: 960 },
  ],
  // 더 기울고 회전된 사진
  tilted: [
    { x: 330, y: 140 },
    { x: 1250, y: 50 },
    { x: 1370, y: 920 },
    { x: 190, y: 1060 },
  ],
  // 위에서 내려다보지만 왼쪽이 더 먼 원근
  steepPerspective: [
    { x: 240, y: 140 },
    { x: 1010, y: 60 },
    { x: 1240, y: 1010 },
    { x: 120, y: 960 },
  ],
  // 카메라를 비스듬히 돌려 든 사진
  rotated: [
    { x: 470, y: 80 },
    { x: 1330, y: 380 },
    { x: 1120, y: 1090 },
    { x: 250, y: 800 },
  ],
};

describe('measureFootFromQuad — 정확한 합성 좌표 기준 오차 ±1mm 이내', () => {
  for (const [name, quad] of Object.entries(SCENES)) {
    it(`${name}: 발 길이 268.0mm · 발볼 104.0mm 를 ±1mm 안에 복원 (실제 오차 < 0.01mm)`, () => {
      const { card, landmarks } = buildScene(quad, false, false);
      const r = measureFootFromQuad(card, landmarks);
      expect(Math.abs(r.lengthMm - TRUTH_LENGTH)).toBeLessThanOrEqual(1);
      expect(Math.abs(r.widthMm - TRUTH_WIDTH)).toBeLessThanOrEqual(1);
      expect(Math.abs(r.lengthMm - TRUTH_LENGTH)).toBeLessThan(0.01);
      expect(Math.abs(r.widthMm - TRUTH_WIDTH)).toBeLessThan(0.01);
      expect(r.cardOrientation).toBe('landscape');
      expect(r.source).toBe('photo');
      expect(r.ratioPct).toBeCloseTo((r.widthMm / r.lengthMm) * 100, 6);
      // ±오차 추정은 0보다 크고 현실적인 범위
      expect(r.uncertaintyLengthMm).toBeGreaterThan(1);
      expect(r.uncertaintyLengthMm).toBeLessThan(8);
      expect(r.uncertaintyWidthMm).toBeGreaterThan(1);
      expect(r.uncertaintyWidthMm).toBeLessThan(8);
    });
  }

  it('픽셀 반올림(±0.5px) 잡음: 평평한 구도는 ±1mm 안, 크게 기운 구도도 ±3mm 안이며 추정 오차 안에 든다', () => {
    for (const [name, quad] of Object.entries(SCENES)) {
      const { card, landmarks } = buildScene(quad, false, true);
      const r = measureFootFromQuad(card, landmarks);
      const errL = Math.abs(r.lengthMm - TRUTH_LENGTH);
      const errW = Math.abs(r.widthMm - TRUTH_WIDTH);
      const limit = name === 'mildPerspective' || name === 'steepPerspective' ? 1 : 3;
      expect(errL, `${name} length error`).toBeLessThanOrEqual(limit);
      expect(errW, `${name} width error`).toBeLessThanOrEqual(limit);
      // 스스로 보고하는 ±불확실성 안에 실제 오차가 들어온다
      expect(errL).toBeLessThanOrEqual(r.uncertaintyLengthMm);
      expect(errW).toBeLessThanOrEqual(r.uncertaintyWidthMm);
    }
  });

  it('카드를 세로로 놓아도(portrait) 비율을 자동으로 바꿔 같은 결과', () => {
    const { card, landmarks } = buildScene(SCENES.mildPerspective!, true, false);
    expect(detectCardOrientation(card)).toBe('portrait');
    const r = measureFootFromQuad(card, landmarks);
    expect(Math.abs(r.lengthMm - TRUTH_LENGTH)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.widthMm - TRUTH_WIDTH)).toBeLessThanOrEqual(1);
    expect(r.cardOrientation).toBe('portrait');
  });

  it('카드 네 모서리는 mm 평면의 (0,0)-(85.6,0)-(85.6,53.98)-(0,53.98) 으로 정확히 간다', () => {
    const { card } = buildScene(SCENES.mildPerspective!);
    const imgPts: Pt[] = [card.tl, card.tr, card.br, card.bl];
    const mmPts: Pt[] = [
      { x: 0, y: 0 },
      { x: CARD_LONG_MM, y: 0 },
      { x: CARD_LONG_MM, y: CARD_SHORT_MM },
      { x: 0, y: CARD_SHORT_MM },
    ];
    const H = computeHomography(imgPts, mmPts);
    for (let i = 0; i < 4; i++) {
      const m = applyHomography(H, imgPts[i]!)!;
      expect(m.x).toBeCloseTo(mmPts[i]!.x, 6);
      expect(m.y).toBeCloseTo(mmPts[i]!.y, 6);
    }
  });

  it('픽셀 오차를 키우면(±2px) 불확실성 추정도 커진다', () => {
    const { card, landmarks } = buildScene(SCENES.mildPerspective!);
    const a = measureFootFromQuad(card, landmarks, { pixelTolerancePx: 1 });
    const b = measureFootFromQuad(card, landmarks, { pixelTolerancePx: 2 });
    expect(b.uncertaintyLengthMm).toBeGreaterThan(a.uncertaintyLengthMm);
  });

  it('국소 배율(mm/px)은 양수이고 사진 배율과 맞는다', () => {
    const { card } = buildScene(SCENES.mildPerspective!);
    const imgPts: Pt[] = [card.tl, card.tr, card.br, card.bl];
    const mmPts: Pt[] = [
      { x: 0, y: 0 },
      { x: CARD_LONG_MM, y: 0 },
      { x: CARD_LONG_MM, y: CARD_SHORT_MM },
      { x: 0, y: CARD_SHORT_MM },
    ];
    const H = computeHomography(imgPts, mmPts);
    const scale = localScaleMmPerPx(H, card.tl);
    // 520mm 평면이 약 1200px → 0.4mm/px 근처
    expect(scale).toBeGreaterThan(0.2);
    expect(scale).toBeLessThan(0.6);
  });
});

describe('measureFootFromQuad — 잘못된 입력', () => {
  it('모서리가 한 줄이면 GeometryError', () => {
    const quad: CardQuad = {
      tl: { x: 0, y: 0 },
      tr: { x: 100, y: 0 },
      br: { x: 200, y: 0 },
      bl: { x: 50, y: 0 },
    };
    expect(() => validateCardQuad(quad)).toThrow(GeometryError);
  });

  it('시계 방향이 아니면 GeometryError', () => {
    const { card, landmarks } = buildScene(SCENES.mildPerspective!);
    const swapped: CardQuad = { tl: card.tl, tr: card.br, br: card.tr, bl: card.bl };
    expect(() => measureFootFromQuad(swapped, landmarks)).toThrow(GeometryError);
  });

  it('점이 너무 작으면 GeometryError', () => {
    const quad: CardQuad = {
      tl: { x: 0, y: 0 },
      tr: { x: 10, y: 0 },
      br: { x: 10, y: 6 },
      bl: { x: 0, y: 6 },
    };
    expect(() => validateCardQuad(quad)).toThrow(GeometryError);
  });

  it('NaN 좌표는 거부', () => {
    const { card, landmarks } = buildScene(SCENES.mildPerspective!);
    expect(() => measureFootFromQuad(card, { ...landmarks, toe: { x: Number.NaN, y: 10 } })).toThrow(GeometryError);
  });
});

describe('수동 보정·직접 입력', () => {
  it('applyFineAdjust 는 원본을 바꾸지 않고 길이·발볼에 델타를 더한다', () => {
    const { card, landmarks } = buildScene(SCENES.mildPerspective!);
    const base = measureFootFromQuad(card, landmarks);
    const adjusted = applyFineAdjust(base, { lengthDeltaMm: 2.5, widthDeltaMm: -3 });
    expect(adjusted.lengthMm).toBeCloseTo(base.lengthMm + 2.5, 9);
    expect(adjusted.widthMm).toBeCloseTo(base.widthMm - 3, 9);
    expect(adjusted.source).toBe('adjusted');
    expect(adjusted.adjustments).toEqual({ lengthDeltaMm: 2.5, widthDeltaMm: -3 });
    expect(base.source).toBe('photo');
  });

  it('measureFromManual 은 줄자 입력을 소수 첫째 자리로 맞춰 쓰고 비율을 계산한다', () => {
    const r = measureFromManual({ lengthMm: 265, widthMm: 100 });
    expect(r.source).toBe('manual');
    expect(r.lengthMm).toBe(265);
    expect(r.widthMm).toBe(100);
    expect(r.ratioPct).toBeCloseTo((100 / 265) * 100, 6);
    expect(r.rectified).toBeNull();
    // 소수 둘째 자리 이하는 첫째 자리로 맞춘다(101.04 → 101, 101.24 → 101.2)
    expect(measureFromManual({ lengthMm: 235, widthMm: 101.04 }).widthMm).toBe(101);
    expect(measureFromManual({ lengthMm: 235, widthMm: 101.24 }).widthMm).toBe(101.2);
  });

  it('0 이하 입력은 GeometryError', () => {
    expect(() => measureFromManual({ lengthMm: 0, widthMm: 100 })).toThrow(GeometryError);
    expect(() => measureFromManual({ lengthMm: 265, widthMm: Number.NaN })).toThrow(GeometryError);
  });

  it('평소 범위를 벗어나면 경고를 돌려준다', () => {
    expect(plausibilityWarnings(268, 104)).toEqual([]);
    expect(plausibilityWarnings(420, 104).length).toBe(1);
    expect(plausibilityWarnings(260, 280).length).toBe(2); // 발볼 범위 초과 + 발볼 ≥ 길이
    expect(plausibilityWarnings(260, 40).length).toBe(1);
  });

  it('입력 검증 경계: 150/150·1/150·340/150 같은 값은 등급을 계산할 수 없도록 막는다', () => {
    expect(isPlausibleMeasurement(270, 118)).toBe(true);
    expect(isPlausibleMeasurement(250, 95)).toBe(true);
    expect(isPlausibleMeasurement(150, 150)).toBe(false); // 발볼 ≥ 길이 + 길이 범위 밖
    expect(isPlausibleMeasurement(1, 150)).toBe(false);
    expect(isPlausibleMeasurement(340, 150)).toBe(false);
    expect(isPlausibleMeasurement(270, 0)).toBe(false);

    expect(() => measureFromManual({ lengthMm: 150, widthMm: 150 })).toThrow(GeometryError);
    expect(() => measureFromManual({ lengthMm: 1, widthMm: 150 })).toThrow(GeometryError);
    expect(() => measureFromManual({ lengthMm: 340, widthMm: 150 })).toThrow(GeometryError);
    // 정상 범위는 그대로 통과한다
    expect(measureFromManual({ lengthMm: 250, widthMm: 118 }).lengthMm).toBe(250);
    expect(measureFromManual({ lengthMm: 320, widthMm: 118 }).widthMm).toBe(118);
  });

  it('줄자 입력 안내는 입력값을 다시 확인하라고 말한다', () => {
    expect(manualInputGuidance(150, 150).join(' ')).toContain('발볼이 발 길이보다 크거나 같아요');
    expect(manualInputGuidance(150, 150).join(' ')).toContain('발 길이 150mm는 보통 범위(180~330mm)를 벗어났어요');
    expect(manualInputGuidance(340, 150).join(' ')).toContain('발볼 150mm는 보통 범위(65~140mm)를 벗어났어요');
    expect(manualInputGuidance(270, 118)).toEqual([]);
  });
});
