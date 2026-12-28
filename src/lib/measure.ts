/**
 * 신용카드(ISO/IEC 7810 ID-1, 85.60 × 53.98 mm) 보정 발 길이·발볼 측정.
 *
 * 1) 사진에서 카드 네 모서리(A→B→C→D, 시계 방향)와 발의 네 점(발끝, 뒤꿈치, 발볼 안쪽, 발볼 바깥쪽)을 받는다.
 * 2) 카드 네 모서리를 실제 크기 직사각형(mm)으로 보내는 사영 변환을 구해, 발의 점들을 mm 평면으로 되돌린다.
 * 3) 발 길이 = 뒤꿈치↔발끝 거리, 발볼 너비 = 발볼 안쪽↔바깥쪽 거리.
 * 4) 손가락으로 찍은 점 오차(px)가 mm로 얼마나 커지는지 국소 야코비안으로 추정해 ±오차로 함께 돌려준다.
 * 5) 카메라 사진이 없거나 각도가 의심될 때는 수동 입력·미세 슬라이더 보정을 쓴다.
 *
 * 사진·좌표는 브라우저 메모리에서만 다룬다. 이 모듈은 네트워크를 쓰지 않는다.
 */

import {
  applyHomography,
  computeHomography,
  distance,
  GeometryError,
  type Mat3,
  type Pt,
} from './homography';
import { roundMeasuredMm } from './grade';

/** ISO/IEC 7810 ID-1 카드 실제 크기(mm). */
export const CARD_LONG_MM = 85.6;
export const CARD_SHORT_MM = 53.98;

export interface CardQuad {
  /** 카드 좌상 */
  tl: Pt;
  /** 카드 우상 */
  tr: Pt;
  /** 카드 우하 */
  br: Pt;
  /** 카드 좌하 */
  bl: Pt;
}

export interface FootLandmarks {
  /** 가장 긴 발가락 끝 */
  toe: Pt;
  /** 뒤꿈치 가장 뒤쪽 끝 */
  heel: Pt;
  /** 발볼(엄지발가락 뿌리 쪽) 안쪽 끝 */
  ballInner: Pt;
  /** 발볼(새끼발가락 뿌리 쪽) 바깥쪽 끝 */
  ballOuter: Pt;
}

export type MeasurementSource = 'photo' | 'adjusted' | 'manual';

export interface MeasurementResult {
  lengthMm: number;
  widthMm: number;
  /** 발볼 / 발길이 × 100 */
  ratioPct: number;
  /** 점 위치 오차(px)를 전파한 길이 불확실성(mm, ±) */
  uncertaintyLengthMm: number;
  /** 점 위치 오차(px)를 전파한 발볼 불확실성(mm, ±) */
  uncertaintyWidthMm: number;
  /** 카드를 가로로 놓았는지(장변=가로) 세로로 놓았는지 — 자동 판별 */
  cardOrientation: 'landscape' | 'portrait';
  source: MeasurementSource;
  /** 카드 원점 기준 mm 좌표(사진 입력일 때). 수동 입력은 null. */
  rectified: { toe: Pt; heel: Pt; ballInner: Pt; ballOuter: Pt } | null;
  adjustments?: { lengthDeltaMm: number; widthDeltaMm: number };
}

export interface MeasureOptions {
  /** 발점(발끝·뒤꿈치·발볼 양끝)을 찍는 손가락 정밀도 가정(px). 기본 1.0px */
  pixelTolerancePx?: number;
  /** 카드 모서리 4점을 맞추는 정밀도 가정(px). 모서리는 각이 뚜렷해 더 정확하다고 본다. 기본 0.5px */
  cornerTolerancePx?: number;
  /** 카드 인쇄·종이 두께·원근 잔차 등 계통 오차(mm). 기본 1.0mm */
  systematicMm?: number;
}

export interface FineAdjustDelta {
  lengthDeltaMm: number;
  widthDeltaMm: number;
}

const EPS = 0.5;

function edge(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 카드 네 점이 사각형(볼록·시계 방향·충분한 면적)인지 검사한다. */
export function validateCardQuad(quad: CardQuad): void {
  const pts: Pt[] = [quad.tl, quad.tr, quad.br, quad.bl];
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      throw new GeometryError('카드 모서리 좌표가 유효하지 않아요.');
    }
  }
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % 4]!;
    const c = pts[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) {
      throw new GeometryError('카드 모서리 A–D가 한 줄에 있어요. 카드처럼 네모로 벌려 주세요.');
    }
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) {
      throw new GeometryError('카드 모서리 A→B→C→D 순서가 시계 방향이 아니에요.');
    }
  }
  let area2 = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % 4]!;
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) / 2 < 100) {
    throw new GeometryError('카드가 화면에서 너무 작아요. 카드가 크게 보이게 다시 찍어 주세요.');
  }
}

/** 카드의 긴 변이 가로인지(landscape) 세로인지(portrait) 이미지 상의 변 길이로 판별한다. */
export function detectCardOrientation(quad: CardQuad): 'landscape' | 'portrait' {
  const horizontal = (edge(quad.tl, quad.tr) + edge(quad.bl, quad.br)) / 2;
  const vertical = (edge(quad.tl, quad.bl) + edge(quad.tr, quad.br)) / 2;
  return horizontal >= vertical ? 'landscape' : 'portrait';
}

/** 이미지→mm 변환의 한 점 주변 국소 배율(mm/px). */
export function localScaleMmPerPx(imgToMm: Mat3, p: Pt, eps = EPS): number {
  const x1 = applyHomography(imgToMm, { x: p.x + eps, y: p.y });
  const x2 = applyHomography(imgToMm, { x: p.x - eps, y: p.y });
  const y1 = applyHomography(imgToMm, { x: p.x, y: p.y + eps });
  const y2 = applyHomography(imgToMm, { x: p.x, y: p.y - eps });
  if (!x1 || !x2 || !y1 || !y2) throw new GeometryError('좌표를 mm 평면으로 옮길 수 없어요.');
  const dx = Math.hypot(x1.x - x2.x, x1.y - x2.y) / (2 * eps);
  const dy = Math.hypot(y1.x - y2.x, y1.y - y2.y) / (2 * eps);
  return Math.hypot(dx, dy) / Math.SQRT2;
}

/** 카드 4점으로 mm 평면 변환을 구해 발의 네 점을 옮긴다 (검증 포함). */
function rectifyOnCardPlane(
  quad: CardQuad,
  landmarks: FootLandmarks,
): { orientation: 'landscape' | 'portrait'; mapped: Record<keyof FootLandmarks, Pt>; imgToMm: Mat3 } {
  validateCardQuad(quad);
  const orientation = detectCardOrientation(quad);
  const cardW = orientation === 'landscape' ? CARD_LONG_MM : CARD_SHORT_MM;
  const cardH = orientation === 'landscape' ? CARD_SHORT_MM : CARD_LONG_MM;

  const imgPts: Pt[] = [quad.tl, quad.tr, quad.br, quad.bl];
  const mmPts: Pt[] = [
    { x: 0, y: 0 },
    { x: cardW, y: 0 },
    { x: cardW, y: cardH },
    { x: 0, y: cardH },
  ];
  const imgToMm = computeHomography(imgPts, mmPts);

  const entries: Array<[keyof FootLandmarks, Pt]> = [
    ['toe', landmarks.toe],
    ['heel', landmarks.heel],
    ['ballInner', landmarks.ballInner],
    ['ballOuter', landmarks.ballOuter],
  ];
  const mapped = {} as Record<keyof FootLandmarks, Pt>;
  for (const [key, p] of entries) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      throw new GeometryError('발 측정점 좌표가 유효하지 않아요.');
    }
    const m = applyHomography(imgToMm, p);
    if (!m) throw new GeometryError('발 측정점을 카드 평면으로 옮길 수 없어요.');
    mapped[key] = m;
  }
  const lengthMm = distance(mapped.toe, mapped.heel);
  const widthMm = distance(mapped.ballInner, mapped.ballOuter);
  if (!(lengthMm > 0) || !(widthMm > 0)) {
    throw new GeometryError('발 길이·발볼이 0으로 계산됐어요. 점을 다시 맞춰 주세요.');
  }
  return { orientation, mapped, imgToMm };
}

function cloneQuad(q: CardQuad): CardQuad {
  return {
    tl: { ...q.tl },
    tr: { ...q.tr },
    br: { ...q.br },
    bl: { ...q.bl },
  };
}

function cloneLandmarks(l: FootLandmarks): FootLandmarks {
  return {
    toe: { ...l.toe },
    heel: { ...l.heel },
    ballInner: { ...l.ballInner },
    ballOuter: { ...l.ballOuter },
  };
}

/**
 * 카드 모서리 4점 + 발점 4점, 각 좌표(8점×2축)를 tolPx 만큼 흔들었을 때 길이·발볼이
 * 얼마나 움직이는지로 민감도를 구한다. 카드에서 멀리 떨어진 발점은 모서리 오차가
 * 원근 변환을 타고 증폭되므로, 모서리 흔들림까지 포함해야 ±오차가 정직해진다.
 */
function sensitivityByTolerance(
  quad: CardQuad,
  landmarks: FootLandmarks,
  baseLengthMm: number,
  baseWidthMm: number,
  landmarkTolPx: number,
  cornerTolPx: number,
): { lengthMm: number; widthMm: number } {
  let sumSqLength = 0;
  let sumSqWidth = 0;
  const keys: Array<keyof FootLandmarks> = ['toe', 'heel', 'ballInner', 'ballOuter'];
  const moves: Array<{ move: (q: CardQuad, l: FootLandmarks) => void; tol: number }> = [];
  for (const k of ['tl', 'tr', 'br', 'bl'] as const) {
    moves.push({
      tol: cornerTolPx,
      move: (q) => {
        q[k].x += cornerTolPx;
      },
    });
    moves.push({
      tol: cornerTolPx,
      move: (q) => {
        q[k].y += cornerTolPx;
      },
    });
  }
  for (const k of keys) {
    moves.push({
      tol: landmarkTolPx,
      move: (_q, l) => {
        l[k].x += landmarkTolPx;
      },
    });
    moves.push({
      tol: landmarkTolPx,
      move: (_q, l) => {
        l[k].y += landmarkTolPx;
      },
    });
  }
  for (const { move, tol } of moves) {
    if (tol <= 0) continue;
    const q = cloneQuad(quad);
    const l = cloneLandmarks(landmarks);
    move(q, l);
    try {
      const { mapped } = rectifyOnCardPlane(q, l);
      const dl = distance(mapped.toe, mapped.heel) - baseLengthMm;
      const dw = distance(mapped.ballInner, mapped.ballOuter) - baseWidthMm;
      sumSqLength += dl * dl;
      sumSqWidth += dw * dw;
    } catch {
      /* 흔들린 점이 퇴화해도 계산은 계속 */
    }
  }
  return { lengthMm: Math.sqrt(sumSqLength), widthMm: Math.sqrt(sumSqWidth) };
}

/**
 * 카드 4점 보정으로 발 길이·발볼을 계산한다.
 * 정확한 합성 좌표 기준 오차 ≤ 0.01mm, 픽셀 반올림(±0.5px) 잡음에서도 ±1mm 안팎을 목표로 한다.
 */
export function measureFootFromQuad(
  quad: CardQuad,
  landmarks: FootLandmarks,
  options: MeasureOptions = {},
): MeasurementResult {
  const { orientation, mapped } = rectifyOnCardPlane(quad, landmarks);
  const lengthMm = distance(mapped.toe, mapped.heel);
  const widthMm = distance(mapped.ballInner, mapped.ballOuter);

  const pixelTolerancePx = options.pixelTolerancePx ?? 1;
  const cornerTolerancePx = options.cornerTolerancePx ?? 0.5;
  const systematicMm = options.systematicMm ?? 1;
  const sens = sensitivityByTolerance(quad, landmarks, lengthMm, widthMm, pixelTolerancePx, cornerTolerancePx);
  const uncertaintyLengthMm = sens.lengthMm + systematicMm;
  const uncertaintyWidthMm = sens.widthMm + systematicMm;

  return {
    lengthMm,
    widthMm,
    ratioPct: (widthMm / lengthMm) * 100,
    uncertaintyLengthMm,
    uncertaintyWidthMm,
    cardOrientation: orientation,
    source: 'photo',
    rectified: {
      toe: mapped.toe,
      heel: mapped.heel,
      ballInner: mapped.ballInner,
      ballOuter: mapped.ballOuter,
    },
  };
}

/** 사진 측정 결과에 미세 슬라이더 보정(± mm)을 적용한 새 결과를 돌려준다. 원본은 바꾸지 않는다. */
export function applyFineAdjust(base: MeasurementResult, delta: FineAdjustDelta): MeasurementResult {
  if (!Number.isFinite(delta.lengthDeltaMm) || !Number.isFinite(delta.widthDeltaMm)) {
    throw new GeometryError('보정값이 유효하지 않아요.');
  }
  const lengthMm = Math.max(50, base.lengthMm + delta.lengthDeltaMm);
  const widthMm = Math.max(30, base.widthMm + delta.widthDeltaMm);
  return {
    ...base,
    lengthMm,
    widthMm,
    ratioPct: (widthMm / lengthMm) * 100,
    source: base.source === 'manual' ? 'manual' : 'adjusted',
    adjustments: { lengthDeltaMm: delta.lengthDeltaMm, widthDeltaMm: delta.widthDeltaMm },
  };
}

/** 성인 발로 볼 수 있는 보통 범위(mm) — 벗어나면 입력·점 위치를 다시 확인해야 한다. */
export const FOOT_LENGTH_MIN_MM = 180;
export const FOOT_LENGTH_MAX_MM = 330;
export const FOOT_WIDTH_MIN_MM = 65;
export const FOOT_WIDTH_MAX_MM = 140;

/** 줄자로 잰 값 직접 입력(카메라 권한 거부·조명 불량 시 폴백). mm는 소수 첫째 자리로 맞춘다. */
export function measureFromManual(entry: { lengthMm: number; widthMm: number }): MeasurementResult {
  const lengthMm = roundMeasuredMm(entry.lengthMm);
  const widthMm = roundMeasuredMm(entry.widthMm);
  if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm)) {
    throw new GeometryError('발 길이와 발볼(mm)을 숫자로 넣어 주세요.');
  }
  if (lengthMm <= 0 || widthMm <= 0) {
    throw new GeometryError('발 길이와 발볼은 0보다 커야 해요.');
  }
  if (!isPlausibleMeasurement(lengthMm, widthMm)) {
    throw new GeometryError(manualInputGuidance(lengthMm, widthMm).join(' '));
  }
  return {
    lengthMm,
    widthMm,
    ratioPct: (widthMm / lengthMm) * 100,
    uncertaintyLengthMm: 0,
    uncertaintyWidthMm: 0,
    cardOrientation: 'landscape',
    source: 'manual',
    rectified: null,
  };
}

/**
 * 성인 발로 볼 수 있는 범위인지 — 등급·추천·매장 카드를 계산해도 되는 입력인지 판단한다.
 * (길이 180~330mm, 발볼 65~140mm, 발볼 < 길이)
 */
export function isPlausibleMeasurement(lengthMm: number, widthMm: number): boolean {
  if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm)) return false;
  if (lengthMm < FOOT_LENGTH_MIN_MM || lengthMm > FOOT_LENGTH_MAX_MM) return false;
  if (widthMm < FOOT_WIDTH_MIN_MM || widthMm > FOOT_WIDTH_MAX_MM) return false;
  if (widthMm >= lengthMm) return false;
  return true;
}

/**
 * 성인 발로 볼 수 있는 범위인지. 벗어나면 점을 잘못 찍었을 가능성이 크다.
 * (길이 180~330mm, 발볼 65~140mm, 발볼 < 길이)
 */
export function plausibilityWarnings(lengthMm: number, widthMm: number): string[] {
  const warnings: string[] = [];
  if (lengthMm < FOOT_LENGTH_MIN_MM || lengthMm > FOOT_LENGTH_MAX_MM) {
    warnings.push(
      `발 길이 ${Math.round(lengthMm)}mm는 보통 범위(${FOOT_LENGTH_MIN_MM}~${FOOT_LENGTH_MAX_MM}mm)를 벗어났어요. 카드 모서리와 점을 다시 확인해 주세요.`,
    );
  }
  if (widthMm < FOOT_WIDTH_MIN_MM || widthMm > FOOT_WIDTH_MAX_MM) {
    warnings.push(`발볼 ${Math.round(widthMm)}mm는 보통 범위(${FOOT_WIDTH_MIN_MM}~${FOOT_WIDTH_MAX_MM}mm)를 벗어났어요. 발볼 두 점을 다시 확인해 주세요.`);
  }
  if (widthMm >= lengthMm) {
    warnings.push('발볼이 발 길이보다 크게 나왔어요. 발볼 점을 길이 방향이 아니라 가로 방향으로 찍었는지 확인해 주세요.');
  }
  return warnings;
}

/**
 * 줄자 직접 입력값이 보통 범위를 벗어났을 때 보여 줄 안내. 사진의 점 위치가 아닌 입력값을 고치도록 말한다.
 */
export function manualInputGuidance(lengthMm: number, widthMm: number): string[] {
  if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm)) {
    return ['발 길이와 발볼(mm)을 숫자로 넣어 주세요.'];
  }
  const messages: string[] = [];
  if (lengthMm < FOOT_LENGTH_MIN_MM || lengthMm > FOOT_LENGTH_MAX_MM) {
    messages.push(
      `발 길이 ${Math.round(lengthMm)}mm는 보통 범위(${FOOT_LENGTH_MIN_MM}~${FOOT_LENGTH_MAX_MM}mm)를 벗어났어요. 줄자로 잰 발 길이를 다시 확인해 주세요.`,
    );
  }
  if (widthMm < FOOT_WIDTH_MIN_MM || widthMm > FOOT_WIDTH_MAX_MM) {
    messages.push(`발볼 ${Math.round(widthMm)}mm는 보통 범위(${FOOT_WIDTH_MIN_MM}~${FOOT_WIDTH_MAX_MM}mm)를 벗어났어요. 줄자로 잰 발볼을 다시 확인해 주세요.`);
  }
  if (widthMm >= lengthMm) {
    messages.push('발볼이 발 길이보다 크거나 같아요. 발볼과 발 길이를 바꿔 넣지 않았는지 확인해 주세요.');
  }
  return messages;
}

/** 화면 표시용 반올림(mm 정수). */
export function roundMm(value: number): number {
  return Math.round(value);
}

/** ±오차 표시용: 1mm 단위로 올림(보수적). */
export function roundUpMm(value: number): number {
  return Math.max(1, Math.ceil(value));
}
