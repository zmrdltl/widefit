/**
 * AI 6곳 성적표와 브랜드별 비교를 한 카드의 전환 탭(AI 6곳 비교 | 브랜드별 비교)으로 묶는다.
 * 두 막대 카드가 세로로 반복되던 문제를 없애고 모바일 길이를 줄인다.
 * 두 패널(#ai-report-root · #brand-report-root)은 한 번에 하나만 보인다.
 */

export type CompareTabKey = 'ai' | 'brand';

export interface CompareTabState {
  ai: { selected: boolean; hidden: boolean };
  brand: { selected: boolean; hidden: boolean };
}

/** 탭 상태 — 선택한 탭만 selected, 나머지는 hidden. 순수 함수라 테스트로 고정한다. */
export function compareTabState(active: CompareTabKey): CompareTabState {
  return {
    ai: { selected: active === 'ai', hidden: active !== 'ai' },
    brand: { selected: active === 'brand', hidden: active !== 'brand' },
  };
}

export interface CompareTabsHandle {
  select: (tab: CompareTabKey) => void;
}

/** #compare-root 안의 탭 버튼과 두 패널을 연결한다. 기본은 AI 6곳 비교 탭. */
export function mountCompareTabs(root: HTMLElement): CompareTabsHandle {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-compare-tab]'));
  const panels: Record<CompareTabKey, HTMLElement | null> = {
    ai: root.querySelector<HTMLElement>('#ai-report-root'),
    brand: root.querySelector<HTMLElement>('#brand-report-root'),
  };

  function select(tab: CompareTabKey): void {
    const st = compareTabState(tab);
    for (const btn of tabs) {
      const key = btn.dataset.compareTab === 'brand' ? 'brand' : 'ai';
      const on = key === tab;
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    for (const key of ['ai', 'brand'] as const) {
      const panel = panels[key];
      if (panel) panel.hidden = st[key].hidden;
    }
  }

  tabs.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      select(btn.dataset.compareTab === 'brand' ? 'brand' : 'ai');
    });
    btn.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      ev.preventDefault();
      const step = ev.key === 'ArrowRight' ? 1 : tabs.length - 1;
      const next = tabs[(i + step) % tabs.length];
      if (!next) return;
      select(next.dataset.compareTab === 'brand' ? 'brand' : 'ai');
      next.focus();
    });
  });

  select('ai');
  return { select };
}
