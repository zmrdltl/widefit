/**
 * 매장 말하기 카드 PNG 이미지 — 외부 라이브러리 없이 Canvas 2D로 카드 한 장을 그린다.
 *
 * 1) layoutCardImage(content, measure) : 순수 레이아웃(상자·글자 줄 위치) — measure만 주면 테스트할 수 있다.
 * 2) drawCardImage(ctx, layout)        : 레이아웃을 캔버스에 그린다.
 * 3) renderCardBlob(content, scale)    : 브라우저에서 캔버스를 만들어 PNG Blob으로 돌려준다(2배 고해상도).
 *
 * 화면 카드와 같은 문구(측정값·말해 보세요·확인 질문·근거 한 줄·측정 주·출처)를 담는다.
 */

import type { StoreCardContent } from './store-card';
import { footWidthLegend } from './store-card';
import type { Sex } from './grade';

export const CARD_IMAGE_FONT_FAMILY = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

export interface CardImageMeta {
  weekBadge: string;
  sex: Sex;
  /** 개인화 한 줄 요약 — 예: 'AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개'. 없으면 생략 */
  personalLine?: string | null;
}

export interface CardImageContent {
  brand: string;
  kind: string;
  weekBadge: string;
  measurementLine: string;
  sizeLine: string | null;
  /** 측정값 아래 강조 상자에 넣는 개인화 한 줄 요약 (없으면 null) */
  personalLine: string | null;
  sayLabel: string;
  say: string;
  fallback: string | null;
  checksLabel: string;
  checks: string[];
  evidenceLine: string | null;
  boundaryNote: string | null;
  legend: string;
  sourceLine: string;
  caption: string;
}

export interface CardTextStyle {
  size: number;
  weight: number;
  color: string;
  lineHeight: number;
}

export interface CardImageBox {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
}

export interface CardImageLine {
  text: string;
  x: number;
  y: number;
  style: CardTextStyle;
}

export interface CardImageLayout {
  width: number;
  height: number;
  boxes: CardImageBox[];
  lines: CardImageLine[];
}

export const CARD_IMAGE_WIDTH = 720;

export const CARD_COLORS = {
  bg: '#F8F9FB',
  card: '#FFFFFF',
  line: '#E5E7EB',
  ink: '#111318',
  soft: '#5E6673',
  accent: '#2563EB',
  accentStrong: '#1D4ED8',
  accentSoft: '#EFF4FF',
  accentLine: '#BFD3FA',
  control: '#7B8494',
};

const STYLE = {
  brand: { size: 34, weight: 900, color: CARD_COLORS.ink, lineHeight: 40 },
  kind: { size: 15, weight: 600, color: CARD_COLORS.soft, lineHeight: 22 },
  badge: { size: 14, weight: 700, color: CARD_COLORS.accentStrong, lineHeight: 20 },
  measure: { size: 30, weight: 850, color: CARD_COLORS.ink, lineHeight: 40 },
  size: { size: 15, weight: 600, color: CARD_COLORS.soft, lineHeight: 23 },
  personal: { size: 19, weight: 800, color: CARD_COLORS.accentStrong, lineHeight: 28 },
  label: { size: 13.5, weight: 750, color: CARD_COLORS.soft, lineHeight: 20 },
  say: { size: 28, weight: 800, color: CARD_COLORS.ink, lineHeight: 38 },
  fallback: { size: 16, weight: 450, color: CARD_COLORS.soft, lineHeight: 24 },
  check: { size: 18, weight: 500, color: CARD_COLORS.ink, lineHeight: 28 },
  note: { size: 13, weight: 450, color: CARD_COLORS.soft, lineHeight: 20 },
  source: { size: 13, weight: 650, color: CARD_COLORS.accentStrong, lineHeight: 20 },
  caption: { size: 12, weight: 500, color: CARD_COLORS.control, lineHeight: 18 },
} satisfies Record<string, CardTextStyle>;

export function cardFont(style: Pick<CardTextStyle, 'size' | 'weight'>): string {
  return `${style.weight} ${style.size}px ${CARD_IMAGE_FONT_FAMILY}`;
}

/** 화면 카드 문구(StoreCardContent)에서 이미지에 담을 내용을 만든다. */
export function buildCardImageContent(card: StoreCardContent, meta: CardImageMeta): CardImageContent {
  return {
    brand: '한치수',
    kind: '매장 말하기 카드',
    weekBadge: meta.weekBadge,
    measurementLine: card.measurementLine,
    sizeLine: card.sizeLine,
    personalLine: meta.personalLine ?? null,
    sayLabel: '말해 보세요',
    say: card.say,
    fallback: card.fallback,
    checksLabel: '매장에서 확인할 것',
    checks: card.checks,
    evidenceLine: card.evidenceLine,
    boundaryNote: card.boundaryNote,
    legend: footWidthLegend(meta.sex),
    sourceLine: `출처: GenRank.com · ${meta.weekBadge}`,
    caption: '발볼 넓은 사이즈는 매장에서 한 번 더 확인하세요',
  };
}

/** 글자를 maxWidth 안에 들어가게 줄바꿈한다(공백 기준, 한 단어가 너무 길면 글자 단위로 자른다). */
export function wrapCardText(
  text: string,
  maxWidth: number,
  style: Pick<CardTextStyle, 'size' | 'weight'>,
  measure: (text: string, style: Pick<CardTextStyle, 'size' | 'weight'>) => number,
): string[] {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (measure(next, style) <= maxWidth) {
      cur = next;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = '';
    }
    if (measure(word, style) <= maxWidth) {
      cur = word;
      continue;
    }
    let piece = '';
    for (const ch of word) {
      if (!piece || measure(piece + ch, style) <= maxWidth) piece += ch;
      else {
        lines.push(piece);
        piece = ch;
      }
    }
    cur = piece;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** 카드 한 장의 상자·글자 줄 위치를 계산한다(순수 함수). */
export function layoutCardImage(
  content: CardImageContent,
  measure: (text: string, style: Pick<CardTextStyle, 'size' | 'weight'>) => number,
): CardImageLayout {
  const width = CARD_IMAGE_WIDTH;
  const outer = 24;
  const cardW = width - outer * 2;
  const padX = 32;
  const innerX = outer + padX;
  const innerW = cardW - padX * 2;
  const boxes: CardImageBox[] = [];
  const lines: CardImageLine[] = [];

  const addBox = (b: CardImageBox) => boxes.push(b);
  const addRule = (y: number) => addBox({ x: innerX, y, w: innerW, h: 1, radius: 0, fill: CARD_COLORS.line });

  let cursor = outer + 24;

  // 머리: 브랜드 표시 + 종류 + 측정 주 배지
  const brandX = innerX + 18;
  addBox({ x: innerX, y: cursor + 2, w: 8, h: 30, radius: 4, fill: CARD_COLORS.accent });
  lines.push({ text: content.brand, x: brandX, y: cursor + 28, style: STYLE.brand });
  const brandW = measure(content.brand, STYLE.brand);
  lines.push({ text: content.kind, x: brandX + brandW + 12, y: cursor + 26, style: STYLE.kind });

  const badgeW = Math.max(0, measure(content.weekBadge, STYLE.badge)) + 26;
  const badgeH = 32;
  const badgeX = innerX + innerW - badgeW;
  const badgeY = cursor + 2;
  addBox({ x: badgeX, y: badgeY, w: badgeW, h: badgeH, radius: 10, fill: CARD_COLORS.accentSoft, stroke: CARD_COLORS.accentLine, lineWidth: 1 });
  lines.push({ text: content.weekBadge, x: badgeX + 13, y: badgeY + 21, style: STYLE.badge });

  cursor += 46;
  addRule(cursor);
  cursor += 18;

  // 측정값
  const addParagraph = (
    text: string,
    style: CardTextStyle,
    x: number,
    maxW: number,
    gapAfter = 0,
  ): number => {
    const wrapped = wrapCardText(text, maxW, style, measure);
    for (const line of wrapped) {
      lines.push({ text: line, x, y: cursor + Math.round(style.size * 0.92), style });
      cursor += style.lineHeight;
    }
    cursor += gapAfter;
    return wrapped.length;
  };

  addParagraph(content.measurementLine, STYLE.measure, innerX, innerW, 2);
  if (content.sizeLine) addParagraph(content.sizeLine, STYLE.size, innerX, innerW, 0);

  // 개인화 한 줄 요약 — 'AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개' (강조 상자)
  if (content.personalLine) {
    cursor += 8;
    const personalWrapped = wrapCardText(content.personalLine, innerW - 28, STYLE.personal, measure);
    const boxH = personalWrapped.length * STYLE.personal.lineHeight + 18;
    addBox({
      x: innerX,
      y: cursor,
      w: innerW,
      h: boxH,
      radius: 12,
      fill: CARD_COLORS.accentSoft,
      stroke: CARD_COLORS.accentLine,
      lineWidth: 1,
    });
    cursor += 9;
    for (const line of personalWrapped) {
      lines.push({ text: line, x: innerX + 14, y: cursor + Math.round(STYLE.personal.size * 0.92), style: STYLE.personal });
      cursor += STYLE.personal.lineHeight;
    }
    cursor += 9;
  }

  cursor += 14;
  addRule(cursor);
  cursor += 16;

  // 말해 보세요
  if (content.say) {
    addParagraph(content.sayLabel, STYLE.label, innerX, innerW, 4);
    addParagraph(content.say, STYLE.say, innerX, innerW, content.fallback ? 4 : 0);
    if (content.fallback) addParagraph(content.fallback, STYLE.fallback, innerX, innerW, 0);
    cursor += 14;
    addRule(cursor);
    cursor += 16;
  }

  // 매장에서 확인할 것
  addParagraph(content.checksLabel, STYLE.label, innerX, innerW, 6);
  const checkTextX = innerX + 36;
  const checkTextW = innerW - 36;
  for (const check of content.checks) {
    const wrapped = wrapCardText(check, checkTextW, STYLE.check, measure);
    const boxY = cursor + 4;
    addBox({ x: innerX, y: boxY, w: 22, h: 22, radius: 6, stroke: CARD_COLORS.control, lineWidth: 2 });
    for (let i = 0; i < wrapped.length; i += 1) {
      lines.push({
        text: wrapped[i] ?? '',
        x: checkTextX,
        y: cursor + Math.round(STYLE.check.size * 0.92),
        style: STYLE.check,
      });
      cursor += STYLE.check.lineHeight;
    }
    cursor += 8;
  }

  cursor += 8;
  addRule(cursor);
  cursor += 14;

  // 근거 한 줄 · 경계 안내 · 발볼 표기 · 출처
  if (content.evidenceLine) addParagraph(content.evidenceLine, STYLE.note, innerX, innerW, 2);
  if (content.boundaryNote) addParagraph(content.boundaryNote, STYLE.note, innerX, innerW, 2);
  addParagraph(content.legend, STYLE.note, innerX, innerW, 8);
  addParagraph(content.sourceLine, STYLE.source, innerX, innerW, 4);
  addParagraph(content.caption, STYLE.caption, innerX, innerW, 0);

  cursor += 24;
  const height = Math.round(cursor + outer);

  // 배경·카드 상자는 맨 앞에 그린다.
  boxes.unshift(
    { x: 0, y: 0, w: width, h: height, radius: 0, fill: CARD_COLORS.bg },
    { x: outer, y: outer, w: cardW, h: height - outer * 2, radius: 28, fill: CARD_COLORS.card, stroke: CARD_COLORS.line, lineWidth: 1.5 },
  );

  return { width, height, boxes, lines };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 레이아웃을 캔버스에 그린다(논리 좌표 = layout.width×layout.height). */
export function drawCardImage(ctx: CanvasRenderingContext2D, layout: CardImageLayout): void {
  ctx.save();
  for (const b of layout.boxes) {
    roundRectPath(ctx, b.x, b.y, b.w, b.h, b.radius);
    if (b.fill) {
      ctx.fillStyle = b.fill;
      ctx.fill();
    }
    if (b.stroke) {
      ctx.strokeStyle = b.stroke;
      ctx.lineWidth = b.lineWidth ?? 1;
      ctx.stroke();
    }
  }
  ctx.textBaseline = 'alphabetic';
  for (const l of layout.lines) {
    ctx.font = cardFont(l.style);
    ctx.fillStyle = l.style.color;
    ctx.fillText(l.text, l.x, l.y);
  }
  ctx.restore();
}

export interface CardImageRender {
  blob: Blob;
  width: number;
  height: number;
}

/** 브라우저에서 카드 PNG를 만든다(scale 2 = 1440px 폭 고해상도). 캔버스가 없으면 null. */
export async function renderCardBlob(content: CardImageContent, scale = 2): Promise<CardImageRender | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const measure = (text: string, style: Pick<CardTextStyle, 'size' | 'weight'>) => {
    ctx.font = cardFont(style);
    return ctx.measureText(text).width;
  };
  const layout = layoutCardImage(content, measure);
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);
  ctx.scale(scale, scale);
  drawCardImage(ctx, layout);
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });
  if (!blob) return null;
  return { blob, width: canvas.width, height: canvas.height };
}

/** PNG 저장 파일 이름 — 예: 한치수-매장카드-2026-52주.png */
export function cardImageFileName(edition: string): string {
  const safe = String(edition || '카드').replace(/[\\/:*?"<>|\s]+/g, '-');
  return `한치수-매장카드-${safe}.png`;
}
