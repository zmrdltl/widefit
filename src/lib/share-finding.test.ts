import { describe, expect, it } from 'vitest';
import { buildFindingShareText } from './share-finding';

describe('첫 화면 발견 한 줄 공유 문장', () => {
  it('화면의 발견 문장을 그대로 이어 붙이고 앱 주소를 덧붙인다', () => {
    const text = buildFindingShareText(
      ["러닝화 질문 6개 중 '발볼'을 물은 질문은 0개예요.", "러닝화 답변 36편에서는 17%(6/36)뿐이에요."],
      'https://zmrdltl.github.io/widefit/',
    );
    expect(text).toBe(
      "직접 세어 본 발견 — 러닝화 질문 6개 중 '발볼'을 물은 질문은 0개예요. 러닝화 답변 36편에서는 17%(6/36)뿐이에요.\n신용카드 한 장으로 발볼 재고, 발볼 넓은 사이즈 있는 신발만 골라 주는 무료 웹앱 한치수: https://zmrdltl.github.io/widefit/",
    );
  });

  it('줄바꿈·연속 공백을 한 칸으로 정리하고 빈 줄은 버린다', () => {
    const text = buildFindingShareText(['  첫 줄\n  이어서  ', '', '   '], 'https://example.test/');
    expect(text).toContain('직접 세어 본 발견 — 첫 줄 이어서\n');
    expect(text).not.toContain('  이어서');
  });

  it('발견 문장이 없어도 주소만 있는 문장을 만들지 않는다(빈 본문 그대로)', () => {
    const text = buildFindingShareText([], 'https://zmrdltl.github.io/widefit/');
    expect(text.startsWith('직접 세어 본 발견 — \n')).toBe(true);
    expect(text).toContain('https://zmrdltl.github.io/widefit/');
  });
});
