/**
 * "데모 사진" 합성 — 카메라 없이도 측정 흐름을 그대로 체험·검증할 수 있는 가짜 촬영본.
 * 실제 사진이 아니라 브라우저에서 그린 그림이며, 화면에 "데모 합성 사진"으로 표시한다.
 *
 * 평면(mm) 위에 카드와 발을 놓고, 사영 변환으로 살짝 기울인 '위에서 찍은 사진'처럼 그린다.
 * 정답 값: 발 길이 268.0mm, 발볼 107.0mm → 남성 기준 2E 넓음 (합성 좌표에서 정확히 계산됨).
 */

import { applyHomography, computeHomography, type Pt } from './homography';
import { CARD_LONG_MM, CARD_SHORT_MM, type CardQuad, type FootLandmarks } from './measure';

export interface DemoScene {
  canvas: HTMLCanvasElement;
  cardCorners: CardQuad;
  landmarks: FootLandmarks;
  truth: { lengthMm: number; widthMm: number };
}

const PLANE_W = 380;
const PLANE_H = 460;
const IMG_W = 1200;
const IMG_H = 1080;

// 카드는 발 옆(발볼 안쪽 옆)에 바짝 — 원근 보정 오차를 줄이려면 카드가 발 가까이 있어야 한다.
const CARD_ORIGIN = { x: 52, y: 248 };
const HEEL = { x: 235, y: 120 };
const TOE = { x: 238, y: 388 };
const BALL_INNER = { x: 180, y: 300 };
const BALL_OUTER = { x: 287, y: 300 };

const FOOT_OUTLINE: Pt[] = [
  { x: 235, y: 120 }, { x: 222, y: 122 }, { x: 210, y: 132 }, { x: 204, y: 150 },
  { x: 201, y: 175 }, { x: 199, y: 205 }, { x: 196, y: 235 }, { x: 191, y: 265 },
  { x: 180, y: 300 }, { x: 186, y: 322 }, { x: 194, y: 342 }, { x: 205, y: 360 },
  { x: 214, y: 372 }, { x: 223, y: 381 }, { x: 231, y: 387 }, { x: 238, y: 388 },
  { x: 246, y: 386 }, { x: 254, y: 380 }, { x: 263, y: 368 }, { x: 272, y: 350 },
  { x: 279, y: 330 }, { x: 287, y: 300 }, { x: 290, y: 270 }, { x: 290, y: 238 },
  { x: 286, y: 208 }, { x: 280, y: 180 }, { x: 274, y: 155 }, { x: 266, y: 135 },
  { x: 254, y: 124 }, { x: 244, y: 120 },
];

function projection(): (p: Pt) => Pt {
  // 살짝 기운 종이 사진처럼: 평면 네 모서리 → 이미지 사다리꼴
  const planeCorners: Pt[] = [
    { x: 0, y: 0 },
    { x: PLANE_W, y: 0 },
    { x: PLANE_W, y: PLANE_H },
    { x: 0, y: PLANE_H },
  ];
  const imageCorners: Pt[] = [
    { x: 122, y: 62 },
    { x: 1122, y: 100 },
    { x: 1094, y: 1012 },
    { x: 88, y: 962 },
  ];
  const planeToImage = computeHomography(planeCorners, imageCorners);
  return (p: Pt) => {
    const q = applyHomography(planeToImage, p);
    if (!q) throw new Error('데모 장면 좌표 변환 실패');
    return q;
  };
}

function tracePolygon(ctx: CanvasRenderingContext2D, pts: readonly Pt[], project: (p: Pt) => Pt): void {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = project(p);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  });
  ctx.closePath();
}

export function createDemoScene(): DemoScene {
  const project = projection();
  const canvas = document.createElement('canvas');
  canvas.width = IMG_W;
  canvas.height = IMG_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스를 만들 수 없어요.');

  // 바닥 — 화이트·쿨그레이 톤
  ctx.fillStyle = '#E6EAF1';
  ctx.fillRect(0, 0, IMG_W, IMG_H);

  // 종이
  ctx.save();
  ctx.shadowColor = 'rgba(17,19,24,0.18)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  tracePolygon(
    ctx,
    [
      { x: 0, y: 0 },
      { x: PLANE_W, y: 0 },
      { x: PLANE_W, y: PLANE_H },
      { x: 0, y: PLANE_H },
    ],
    project,
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // 카드
  const cardPlane: Pt[] = [
    { x: CARD_ORIGIN.x, y: CARD_ORIGIN.y },
    { x: CARD_ORIGIN.x + CARD_LONG_MM, y: CARD_ORIGIN.y },
    { x: CARD_ORIGIN.x + CARD_LONG_MM, y: CARD_ORIGIN.y + CARD_SHORT_MM },
    { x: CARD_ORIGIN.x, y: CARD_ORIGIN.y + CARD_SHORT_MM },
  ];
  tracePolygon(ctx, cardPlane, project);
  ctx.fillStyle = '#F4F6FA';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#111318';
  ctx.stroke();

  // 카드 칩 + 번호 줄(장식)
  const chipPlane: Pt[] = [
    { x: CARD_ORIGIN.x + 10, y: CARD_ORIGIN.y + 30 },
    { x: CARD_ORIGIN.x + 24, y: CARD_ORIGIN.y + 30 },
    { x: CARD_ORIGIN.x + 24, y: CARD_ORIGIN.y + 42 },
    { x: CARD_ORIGIN.x + 10, y: CARD_ORIGIN.y + 42 },
  ];
  tracePolygon(ctx, chipPlane, project);
  ctx.fillStyle = '#BFD3FA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1D4ED8';
  ctx.stroke();

  ctx.strokeStyle = '#CBD2DC';
  ctx.lineWidth = 4;
  for (let row = 0; row < 3; row++) {
    const y0 = CARD_ORIGIN.y + 12 + row * 7;
    const x0 = CARD_ORIGIN.x + 32;
    const x1 = CARD_ORIGIN.x + 78 - row * 6;
    const a = project({ x: x0, y: y0 });
    const b = project({ x: x1, y: y0 });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // 발 모양
  ctx.save();
  ctx.shadowColor = 'rgba(17,19,24,0.18)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  tracePolygon(ctx, FOOT_OUTLINE, project);
  ctx.fillStyle = '#DCE6F7';
  ctx.fill();
  ctx.restore();
  tracePolygon(ctx, FOOT_OUTLINE, project);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#475569';
  ctx.stroke();

  // 발가락 힌트(짧은 선 4개) — 일러스트일 뿐 측정에 쓰지 않는다
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const x = 223 + i * 9;
    const a = project({ x, y: 368 });
    const b = project({ x, y: 380 });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const cardCorners: CardQuad = {
    tl: project(cardPlane[0]!),
    tr: project(cardPlane[1]!),
    br: project(cardPlane[2]!),
    bl: project(cardPlane[3]!),
  };
  const landmarks: FootLandmarks = {
    toe: project(TOE),
    heel: project(HEEL),
    ballInner: project(BALL_INNER),
    ballOuter: project(BALL_OUTER),
  };

  const truth = {
    lengthMm: Math.hypot(TOE.x - HEEL.x, TOE.y - HEEL.y),
    widthMm: Math.hypot(BALL_OUTER.x - BALL_INNER.x, BALL_OUTER.y - BALL_INNER.y),
  };

  return { canvas, cardCorners, landmarks, truth };
}
