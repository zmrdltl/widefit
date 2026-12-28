/**
 * 브랜드별 발볼 사각지대 비교 — AI가 추천한 러닝화를 브랜드로 나눠,
 * 브랜드별 모델 수(분모)와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수(분자)·비율을 비교한다.
 *
 * - 모델이 2개 이상인 브랜드만 비교한다(1개뿐인 브랜드는 따로 적고 비교에서 뺀다).
 * - 숫자는 모두 스냅샷(models)에서 계산한다 — 하드코딩하지 않는다.
 * - 각 줄을 누르면 아래 '내 발에 맞는 신발' 목록이 그 브랜드만 남는다.
 * - 모델이 2개 이상인 브랜드에는 전용 정적 페이지(/widefit/brand/<slug>/)로 가는 링크를 붙인다.
 */

import type { Snapshot } from '../data/types';
import {
  EVIDENCE_COUNT_LABELS,
  GENRANK_RUNNING_CATEGORY_URL,
  brandWideStats,
  type BrandWideRow,
} from '../../scripts/lib/page-meta.mjs';
import { brandHref } from '../lib/url-state';
import { el } from './dom';
import { brandModelLinks, type GenrankLinkItem } from './genrank-links';
import { weekBadgeEl, weekBadgeText } from './week-badge';

export interface BrandReportData {
  /** 비교 대상 — 모델이 2개 이상인 브랜드(비율 내림차순) */
  rows: BrandWideRow[];
  /** 모델이 1개뿐이라 비교에서 뺀 브랜드 */
  minor: BrandWideRow[];
  top: BrandWideRow | null;
  low: BrandWideRow | null;
  totalModels: number;
  panelCount: number;
  weekBadge: string;
  /** 실제 계산값으로만 만든 한 줄 인사이트 */
  insight: string;
  /** 기준 설명 (표본 28개 안 · 남성 2E 기준) */
  basisNote: string;
}

export function brandReportOf(snapshot: Snapshot): BrandReportData {
  const all = brandWideStats(snapshot);
  const rows = all.filter((r) => r.major);
  const minor = all.filter((r) => !r.major);
  const totalModels = snapshot.models.length;
  const panelCount = snapshot.panel?.length ?? snapshot.models[0]?.aiTotal ?? 6;
  const top = rows[0] ?? null;
  const low = rows.length > 1 ? rows[rows.length - 1] ?? null : null;
  const middle = rows.slice(1, rows.length - 1);
  const midPcts = new Set(middle.map((r) => r.pct));
  const midText =
    middle.length === 0
      ? ''
      : midPcts.size === 1
        ? ` 나머지 ${middle.map((r) => r.brand).join('·')}도 ${middle[0]!.pct}%예요.`
        : ` 나머지는 ${middle.map((r) => `${r.brand} ${r.pct}%`).join(' · ')}예요.`;
  const insight =
    top && low
      ? `이 ${totalModels}개 모델 안에서, 모델이 2개 이상인 브랜드 ${rows.length}곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 ${top.brand}(${top.total}개 중 ${top.confirmed}개, ${top.pct}%)이고, 가장 낮은 브랜드는 ${low.brand}(${low.total}개 중 ${low.confirmed}개, ${low.pct}%)예요.${midText}`
      : top
        ? `이 ${totalModels}개 모델 안에서, 모델이 2개 이상인 브랜드는 ${top.brand} 한 곳(${top.total}개 중 ${top.confirmed}개, ${top.pct}%)이에요.`
        : '';
  const minorText =
    minor.length > 0 ? ` 모델이 1개뿐인 브랜드 ${minor.length}곳(${minor.map((r) => r.brand).join('·')})은 비교에서 뺐어요.` : '';
  const basisNote =
    `AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 ${totalModels}개 안에서만 집계했어요. 브랜드별로 모델 수가 다르니 비율과 개수를 함께 봐 주세요.` +
    minorText +
    ` 확인된 모델은 제조사 공식·판매처 참고·과거 확인을 합한 수이고, 확인 못 함과 없음은 분모에만 들어가요. 남성 2E 기준이며 이 ${totalModels}개 표본 밖의 모델이나 브랜드 전체 제품군을 비교한 건 아니에요.`;

  return {
    rows,
    minor,
    top,
    low,
    totalModels,
    panelCount,
    weekBadge: weekBadgeText(snapshot.meta),
    insight,
    basisNote,
  };
}

export interface BrandReportCallbacks {
  /** 브랜드 줄을 눌렀을 때 — 그 브랜드만 모델 목록에 남긴다 */
  onSelectBrand: (brand: string) => void;
}

export function mountBrandReport(root: HTMLElement, snapshot: Snapshot, callbacks: BrandReportCallbacks): void {
  const d = brandReportOf(snapshot);

  // 이 브랜드 모델의 GenRank 모델 원문 링크 — 브랜드 숫자 줄 바로 옆에 붙인다.
  const linksLine = (items: GenrankLinkItem[]) => {
    if (items.length === 0) return null;
    const parts: Array<Node | string> = [el('span', { class: 'brand-report-links-label' }, ['GenRank.com 모델 원문: '])];
    items.forEach((item, i) => {
      if (i > 0) parts.push(document.createTextNode(' · '));
      parts.push(
        el('a', { class: 'inline-link brand-report-link', href: item.url, target: '_blank', rel: 'noopener noreferrer' }, [
          item.label,
          el('span', { 'aria-hidden': 'true' }, [' ↗']),
        ]),
      );
    });
    return el('p', { class: 'brand-report-links' }, parts);
  };

  const rowItems = d.rows.map((row, i) => {
    const breakdown = [
      `${EVIDENCE_COUNT_LABELS.official} ${row.official}`,
      `${EVIDENCE_COUNT_LABELS.retailer} ${row.retailer}`,
      ...(row.pastRecord > 0 ? [`${EVIDENCE_COUNT_LABELS.past_record} ${row.pastRecord}`] : []),
      `${EVIDENCE_COUNT_LABELS.unconfirmed} ${row.unconfirmed}`,
      `${EVIDENCE_COUNT_LABELS.none} ${row.none}`,
    ].join(' · ');

    const button = el(
      'button',
      {
        type: 'button',
        class: 'brand-report-open',
        'data-act': 'brand-select',
        'data-brand': row.brand,
      },
      [
        el('span', { class: 'brand-report-top' }, [
          el('span', { class: 'brand-report-rank', 'aria-hidden': 'true' }, [String(i + 1)]),
          el('span', { class: 'brand-report-name' }, [row.brand]),
          el('span', { class: 'brand-report-score' }, [
            el('b', {}, [`${row.confirmed}/${row.total}개`]),
            el('span', { class: 'brand-report-pct' }, [` · ${row.pct}%`]),
          ]),
        ]),
        el('span', { class: 'brand-report-track', 'aria-hidden': 'true' }, [
          el('span', {
            class: `brand-report-fill${i === 0 ? ' is-top' : ''}`,
            style: `width:${Math.max(1.5, row.pct).toFixed(1)}%`,
          }),
        ]),
        el('span', { class: 'brand-report-sub' }, [
          el('span', { class: 'brand-report-breakdown' }, [`근거 등급: ${breakdown}`]),
          el('span', { class: 'brand-report-more' }, ['이 브랜드만 보기 →']),
        ]),
      ],
    );
    button.addEventListener('click', () => callbacks.onSelectBrand(row.brand));
    const links = linksLine(brandModelLinks(row.models as ReadonlyArray<{ name: string; url?: string }>));
    return el('li', { class: 'brand-report-row', 'data-brand': row.brand }, links ? [button, links] : [button]);
  });

  const pageLinks = d.rows.length
    ? el('p', { class: 'brand-report-pages' }, [
        '브랜드 전용 주소: ',
        ...d.rows.flatMap((row, i) => [
          ...(i > 0 ? [' · '] : []),
          el('a', { class: 'inline-link', href: brandHref(row.slug) }, [row.brand]),
        ]),
      ])
    : null;

  const body: Array<Node | string> =
    rowItems.length > 0
      ? [
          el('ol', { class: 'brand-report-list', 'aria-label': `브랜드 ${d.rows.length}곳 발볼 넓은 사이즈 확인 비율` }, rowItems),
          el('p', { class: 'brand-report-insight' }, [d.insight]),
          el('p', { class: 'brand-report-basis' }, [d.basisNote]),
          ...(pageLinks ? [pageLinks] : []),
        ]
      : [el('p', { class: 'brand-report-basis' }, ['이 스냅샷에는 브랜드별로 비교할 모델이 없어 비교 카드를 만들지 않았어요.'])];

  root.replaceChildren(
    el('section', { class: 'brand-report', 'aria-labelledby': 'brand-report-title' }, [
      el('div', { class: 'brand-report-head' }, [
        el('p', { class: 'overline' }, ['브랜드별 발볼 사각지대']),
        el('h2', { class: 'brand-report-title', id: 'brand-report-title' }, ['브랜드마다 발볼 넓은 사이즈가 확인된 모델은 몇 개일까?']),
        el('p', { class: 'brand-report-lede' }, [
          el('span', {}, [
            `AI가 추천한 러닝화 ${d.totalModels}개를 브랜드로 나눠, 모델 수와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수를 비교했어요. `,
          ]),
          weekBadgeEl(snapshot.meta),
        ]),
      ]),
      ...body,
      el('p', { class: 'brand-report-source' }, [
        '출처: ',
        el(
          'a',
          { class: 'inline-link', href: GENRANK_RUNNING_CATEGORY_URL, target: '_blank', rel: 'noopener noreferrer' },
          ['GenRank.com', el('span', { 'aria-hidden': 'true' }, [' ↗'])],
        ),
        ` · ${d.weekBadge} 측정 · 줄을 누르면 그 브랜드 모델만 보여요 · 표본 ${d.totalModels}개 안에서만 집계`,
      ]),
    ]),
  );
}
