import { describe, expect, it } from 'vitest';
import {
  buildCardImageContent,
  cardImageFileName,
  cardFont,
  CARD_IMAGE_WIDTH,
  drawCardImage,
  layoutCardImage,
  wrapCardText,
  type CardImageContent,
  type CardTextStyle,
} from './card-image';
import type { StoreCardContent } from './store-card';

const measure = (text: string, style: Pick<CardTextStyle, 'size' | 'weight'>) => {
  let w = 0;
  for (const ch of text) w += /[\u3131-\uD79D]/.test(ch) ? style.size : style.size * 0.56;
  return w;
};

function sampleCard(): StoreCardContent {
  return {
    ready: true,
    measurementLine: '발 268mm · 발볼 107mm · 2E · 넓음',
    sizeLine: '추천 사이즈 270mm',
    say: '"ASICS Novablast 6, 2E 270mm 있나요?"',
    fallback: null,
    checks: [
      '이 모델에 발볼 넓은 사이즈(2E)가 있나요?',
      '2E 270mm 재고가 있나요?',
      '신었을 때 발볼이 조이지 않나요?',
    ],
    plainText: 'plain',
    mockNote: null,
    boundaryNote: null,
    evidenceLine: '근거: 제조사 공식 · 품번 1011C242.002 · 확인일 2026-12-26',
  };
}

function sampleContent(): CardImageContent {
  return buildCardImageContent(sampleCard(), { weekBadge: '2026-52주 (2026-12-20 기준)', sex: 'men' });
}

describe('buildCardImageContent — 카드 이미지에 담는 문구', () => {
  it('화면 카드와 같은 문구·측정 주·출처·발볼 표기를 담는다', () => {
    const c = sampleContent();
    expect(c.brand).toBe('한치수');
    expect(c.kind).toBe('매장 말하기 카드');
    expect(c.weekBadge).toBe('2026-52주 (2026-12-20 기준)');
    expect(c.measurementLine).toBe('발 268mm · 발볼 107mm · 2E · 넓음');
    expect(c.say).toBe('"ASICS Novablast 6, 2E 270mm 있나요?"');
    expect(c.checks).toHaveLength(3);
    expect(c.sourceLine).toBe('출처: GenRank.com · 2026-52주 (2026-12-20 기준)');
    expect(c.legend).toBe('발볼 표기(남성): 보통(D) · 넓음(2E) · 아주 넓음(4E)');
    expect(c.caption).toContain('매장에서 한 번 더 확인');
  });

  it('여성 기준이면 여성 발볼 표기를 쓴다', () => {
    const c = buildCardImageContent(sampleCard(), { weekBadge: '2026-52주 (2026-12-20 기준)', sex: 'women' });
    expect(c.legend).toBe('발볼 표기(여성): 보통(B) · 넓음(D) · 아주 넓음(2E)');
    expect(c.personalLine).toBeNull();
  });

  it('personalLine을 주면 개인화 한 줄이 content에 들어가고 레이아웃에 강조 상자와 함께 그려진다', () => {
    const line = 'AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개';
    const withLine = buildCardImageContent(sampleCard(), {
      weekBadge: '2026-52주 (2026-12-20 기준)',
      sex: 'men',
      personalLine: line,
    });
    expect(withLine.personalLine).toBe(line);
    const base = layoutCardImage(sampleContent(), measure);
    const withLayout = layoutCardImage(withLine, measure);
    expect(withLayout.height).toBeGreaterThan(base.height);
    expect(withLayout.lines.map((l) => l.text).join(' ')).toContain(line);
    for (const l of withLayout.lines) {
      expect(l.x).toBeGreaterThanOrEqual(24);
      expect(l.x + measure(l.text, l.style)).toBeLessThanOrEqual(withLayout.width - 24 + 0.01);
      expect(l.y).toBeLessThan(withLayout.height - 24);
    }
    for (const b of withLayout.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(withLayout.width + 0.01);
      expect(b.y + b.h).toBeLessThanOrEqual(withLayout.height + 0.01);
    }
  });
});

describe('layoutCardImage — 상자·글자 줄 계산(순수 함수)', () => {
  const content = sampleContent();
  const layout = layoutCardImage(content, measure);
  const allText = layout.lines.map((l) => l.text).join(' ');

  it('720px 폭 안에 모든 글자 줄과 상자가 들어가고 높이가 내용에 맞게 늘어난다', () => {
    expect(layout.width).toBe(CARD_IMAGE_WIDTH);
    expect(layout.height).toBeGreaterThan(500);
    expect(layout.boxes.length).toBeGreaterThan(10);
    expect(layout.lines.length).toBeGreaterThan(12);
    for (const l of layout.lines) {
      expect(l.x).toBeGreaterThanOrEqual(24);
      expect(l.x + measure(l.text, l.style)).toBeLessThanOrEqual(layout.width - 24 + 0.01);
      expect(l.y).toBeGreaterThan(24);
      expect(l.y).toBeLessThan(layout.height - 24);
    }
    for (const b of layout.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(layout.width + 0.01);
      expect(b.y + b.h).toBeLessThanOrEqual(layout.height + 0.01);
    }
  });

  it('브랜드·측정 주·측정값·말해 보세요·확인 질문·근거·출처가 빠짐없이 들어간다', () => {
    expect(allText).toContain('한치수');
    expect(allText).toContain('매장 말하기 카드');
    expect(allText).toContain('2026-52주 (2026-12-20 기준)');
    expect(allText).toContain('발 268mm · 발볼 107mm · 2E · 넓음');
    expect(allText).toContain('말해 보세요');
    expect(allText).toContain('ASICS Novablast 6, 2E 270mm 있나요?');
    expect(allText).toContain('매장에서 확인할 것');
    for (const check of content.checks) expect(allText).toContain(check);
    expect(allText).toContain('근거: 제조사 공식');
    expect(allText).toContain('출처: GenRank.com · 2026-52주 (2026-12-20 기준)');
    expect(allText).toContain('발볼 표기(남성)');
  });

  it('확인 질문 수만큼 체크 상자가 그려진다', () => {
    // 체크 상자는 테두리만 있는 상자(stroke 있고 fill 없음)
    const checkBoxes = layout.boxes.filter((b) => b.stroke && !b.fill && b.radius === 6);
    expect(checkBoxes).toHaveLength(content.checks.length);
  });

  it('긴 문장도 폭을 넘지 않게 줄바꿈된다', () => {
    const long = layoutCardImage(
      { ...content, say: '아주 긴 문장을 여러 번 이어 붙여 카드 폭을 넘기게 만든 문장이에요. '.repeat(6) },
      measure,
    );
    for (const l of long.lines) {
      expect(measure(l.text, l.style)).toBeLessThanOrEqual(layout.width - 24);
    }
    expect(long.height).toBeGreaterThan(layout.height);
  });
});

describe('wrapCardText — 줄바꿈', () => {
  it('공백 기준으로 나누고, 한 단어가 너무 길면 글자 단위로 자른다', () => {
    const style = { size: 20, weight: 500 };
    const lines = wrapCardText('가나다라마바사 아자차카타 파하', 100, style, measure);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(measure(line, style)).toBeLessThanOrEqual(100);
    const hard = wrapCardText('가'.repeat(30), 100, style, measure);
    expect(hard.length).toBeGreaterThan(1);
    for (const line of hard) expect(measure(line, style)).toBeLessThanOrEqual(100);
  });
});

describe('drawCardImage — 캔버스 그리기 호출', () => {
  it('상자와 글자 줄을 모두 그린다', () => {
    const content = sampleContent();
    const layout = layoutCardImage(content, measure);
    const texts: string[] = [];
    let fills = 0;
    let strokes = 0;
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      save: () => undefined,
      restore: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      arcTo: () => undefined,
      closePath: () => undefined,
      fill: () => {
        fills += 1;
      },
      stroke: () => {
        strokes += 1;
      },
      fillText: (text: string) => {
        texts.push(text);
      },
    } as unknown as CanvasRenderingContext2D;
    drawCardImage(ctx, layout);
    expect(texts).toHaveLength(layout.lines.length);
    expect(texts.join(' ')).toContain('한치수');
    expect(fills).toBeGreaterThan(0);
    expect(strokes).toBeGreaterThan(0);
    expect(cardFont({ size: 20, weight: 700 })).toContain('Pretendard');
  });
});

describe('cardImageFileName — 저장 파일 이름', () => {
  it('측정 주를 넣고 공백·특수문자를 안전하게 바꾼다', () => {
    expect(cardImageFileName('2026-52주')).toBe('한치수-매장카드-2026-52주.png');
    expect(cardImageFileName('2026/52 주')).toBe('한치수-매장카드-2026-52-주.png');
    expect(cardImageFileName('')).toBe('한치수-매장카드-카드.png');
  });
});
