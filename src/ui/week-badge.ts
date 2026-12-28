/**
 * 측정 주 배지 — 데이터 카드 본문 바로 옆에 붙는 `2026-52주 (2026-12-20 기준)` 한 줄.
 * 모든 카드·표·매장 카드가 같은 문구를 쓰도록 이 함수 하나만 쓴다.
 */

import type { Snapshot } from '../data/types';
import { el } from './dom';

export type WeekMeta = Pick<Snapshot['meta'], 'edition' | 'weekStart'>;

export function weekBadgeText(meta: WeekMeta): string {
  return `${meta.edition} (${meta.weekStart} 기준)`;
}

export function weekBadgeEl(meta: WeekMeta, extraClass = ''): HTMLElement {
  return el('span', { class: `week-badge${extraClass ? ` ${extraClass}` : ''}`, 'data-week-badge': weekBadgeText(meta) }, [
    weekBadgeText(meta),
  ]);
}
