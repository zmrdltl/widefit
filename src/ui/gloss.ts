/**
 * 2E·4E가 처음 나오는 자리에 바로 붙이는 쉬운 한 줄 풀이.
 * 처음 보는 사람은 E가 무슨 뜻인지 모른다(2026-12-28 무배경 평가 지적).
 */

import { el } from './dom';

export const GRADE_GLOSS_TEXT = '2E = 넓음 · 4E = 아주 넓음';
export const GRADE_GLOSS_LINE = `${GRADE_GLOSS_TEXT} — 신발 회사 발볼 폭 표기예요.`;

export function glossLineEl(): HTMLElement {
  return el('p', { class: 'gloss-line', 'data-gloss': '2e-4e' }, [GRADE_GLOSS_LINE]);
}
