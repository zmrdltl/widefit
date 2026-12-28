/**
 * AI별 발볼 넓은 신발 추천 비교 —
 * 각 AI가 러닝화 답변에서 부른 모델 중
 * 발볼 넓은 사이즈(남성 2E 기준)가 확인된 모델이 몇 개인지 비율로 비교한다.
 *
 * 숫자는 모두 스냅샷(models[].aiIds · wide)에서 계산한다 — 하드코딩하지 않는다.
 * 각 줄(숫자)을 누르면 그 AI의 실제 러닝화 답변 6편이 근거 드로어로 열린다.
 */

import type { Snapshot } from '../data/types';
import { EVIDENCE_COUNT_LABELS, evidenceCountsForGrade, GENRANK_RUNNING_CATEGORY_URL } from '../../scripts/lib/page-meta.mjs';
import { el } from './dom';
import { openAnswersForAi } from './evidence-drawer';
import { aiQuestionLinks, type GenrankLinkItem } from './genrank-links';
import { weekBadgeEl, weekBadgeText } from './week-badge';

export interface AiReportRow {
  aiId: string;
  name: string;
  provider: string;
  /** 이 AI가 부른 추천 모델 수 (분모) */
  recommended: number;
  /** 발볼 넓은 사이즈(남성 2E 기준)가 확인된 모델 수 (분자) */
  wideConfirmed: number;
  /** Math.round(wideConfirmed / recommended * 100) */
  widePct: number;
  official: number;
  retailer: number;
  pastRecord: number;
  unconfirmed: number;
  none: number;
}

export interface AiReportData {
  rows: AiReportRow[];
  /** 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI */
  top: AiReportRow | null;
  /** 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 낮은 AI */
  low: AiReportRow | null;
  /** 발볼 넓은 사이즈가 확인된 모델 수가 가장 많은 AI (비율 1위와 다를 수 있다) */
  mostConfirmed: AiReportRow | null;
  totalModels: number;
  weekBadge: string;
  /** 실제 계산값으로만 만든 한 줄 인사이트 */
  insight: string;
  /** 기준 설명 */
  basisNote: string;
}

/** 한 AI가 부른 모델의 발볼 넓은 사이즈(남성 2E 기준) 확인 비율. */
export function aiReportOf(snapshot: Snapshot): AiReportData {
  const panel = snapshot.panel ?? [];
  const totalModels = snapshot.models.length;
  const rows: AiReportRow[] = [];
  for (const p of panel) {
    const models = snapshot.models.filter((m) => Array.isArray(m.aiIds) && m.aiIds.includes(p.id));
    if (models.length === 0) continue;
    const c = evidenceCountsForGrade(models, 'men', 'wide');
    const recommended = models.length;
    const wideConfirmed = c.official + c.retailer + c.past_record;
    rows.push({
      aiId: p.id,
      name: p.name,
      provider: p.provider,
      recommended,
      wideConfirmed,
      widePct: recommended > 0 ? Math.round((wideConfirmed / recommended) * 100) : 0,
      official: c.official,
      retailer: c.retailer,
      pastRecord: c.past_record,
      unconfirmed: c.unconfirmed,
      none: c.none,
    });
  }
  rows.sort(
    (a, b) =>
      b.widePct - a.widePct ||
      b.wideConfirmed - a.wideConfirmed ||
      b.recommended - a.recommended ||
      a.name.localeCompare(b.name, 'ko'),
  );
  const top = rows[0] ?? null;
  const low = rows.length > 1 ? rows[rows.length - 1] ?? null : null;
  // 비율 1위와 절대 개수 1위는 다를 수 있다 — 개수는 따로 정렬해 구한다.
  const mostConfirmed =
    rows.length > 0
      ? [...rows].sort(
          (a, b) =>
            b.wideConfirmed - a.wideConfirmed ||
            b.widePct - a.widePct ||
            b.recommended - a.recommended ||
            a.name.localeCompare(b.name, 'ko'),
        )[0] ?? null
      : null;
  const sampleLead = `이 ${totalModels}개 모델 안에서, `;
  const mostNote =
    mostConfirmed && low && mostConfirmed.aiId !== top?.aiId
      ? ` (확인된 모델 개수는 ${mostConfirmed.name}가 ${mostConfirmed.wideConfirmed}개로 가장 많아요.)`
      : '';
  const insight =
    top && low
      ? `${sampleLead}언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 ${top.name}(${top.recommended}개 중 ${top.wideConfirmed}개, ${top.widePct}%)이고, 비율이 가장 낮은 AI는 ${low.name}(${low.recommended}개 중 ${low.wideConfirmed}개, ${low.widePct}%)예요.${mostNote}`
      : top
        ? `${sampleLead}언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 ${top.name}(${top.recommended}개 중 ${top.wideConfirmed}개, ${top.widePct}%)예요.`
        : '';
  const basisNote = `AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 ${totalModels}개를 기준으로 세었어요. 각 AI가 그중 몇 개를 불렀는지가 분모이고, 남성 2E 기준으로 발볼 넓은 사이즈가 확인된 모델(제조사 공식·판매처 참고·과거 확인)이 분자예요. 확인 못 함과 없음은 분모에만 들어가요. 이 ${totalModels}개 표본 밖의 모델이나 AI 서비스 전체 성능을 비교한 건 아니에요.`;
  return {
    rows,
    top,
    low,
    mostConfirmed,
    totalModels,
    weekBadge: weekBadgeText(snapshot.meta),
    insight,
    basisNote,
  };
}

export function mountAiReport(root: HTMLElement, snapshot: Snapshot): void {
  const d = aiReportOf(snapshot);

  // 이 AI의 답이 실린 GenRank 질문 원문 링크 — 숫자 줄 바로 옆에 붙인다.
  const linksLine = (items: GenrankLinkItem[]) => {
    if (items.length === 0) return null;
    const parts: Array<Node | string> = [el('span', { class: 'ai-report-links-label' }, ['GenRank.com 원문 질문: '])];
    items.forEach((item, i) => {
      if (i > 0) parts.push(document.createTextNode(' · '));
      parts.push(
        el('a', { class: 'inline-link ai-report-link', href: item.url, target: '_blank', rel: 'noopener noreferrer' }, [
          item.label,
          el('span', { 'aria-hidden': 'true' }, [' ↗']),
        ]),
      );
    });
    return el('p', { class: 'ai-report-links' }, parts);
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
        class: 'ai-report-open',
        'data-act': 'ai-evidence',
        'data-ai-id': row.aiId,
      },
      [
        el('span', { class: 'ai-report-top' }, [
          el('span', { class: 'ai-report-rank', 'aria-hidden': 'true' }, [String(i + 1)]),
          el('span', { class: 'ai-report-name' }, [row.name]),
          ...(row.provider ? [el('span', { class: 'ai-report-provider' }, [row.provider])] : []),
          el('span', { class: 'ai-report-score' }, [
            el('b', {}, [`${row.wideConfirmed}/${row.recommended}개`]),
            el('span', { class: 'ai-report-pct' }, [` · ${row.widePct}%`]),
          ]),
        ]),
        el('span', { class: 'ai-report-track', 'aria-hidden': 'true' }, [
          el('span', {
            class: `ai-report-fill${i === 0 ? ' is-top' : ''}`,
            style: `width:${Math.max(1.5, row.widePct).toFixed(1)}%`,
          }),
        ]),
        el('span', { class: 'ai-report-sub' }, [
          el('span', { class: 'ai-report-breakdown' }, [`근거 등급: ${breakdown}`]),
          el('span', { class: 'ai-report-more' }, ['답변 근거 보기 →']),
        ]),
      ],
    );
    button.addEventListener('click', () => {
      openAnswersForAi(snapshot, row.aiId, {
        recommended: row.recommended,
        wideConfirmed: row.wideConfirmed,
        widePct: row.widePct,
      });
    });
    const links = linksLine(aiQuestionLinks(snapshot, row.aiId));
    return el('li', { class: 'ai-report-row', 'data-ai-id': row.aiId }, links ? [button, links] : [button]);
  });

  const body: Array<Node | string> =
    rowItems.length > 0
      ? [
          el('ol', { class: 'ai-report-list', 'aria-label': 'AI별 발볼 넓은 사이즈 확인 비율' }, rowItems),
          el('p', { class: 'ai-report-insight' }, [d.insight]),
          el('p', { class: 'ai-report-basis' }, [d.basisNote]),
        ]
      : [el('p', { class: 'ai-report-basis' }, ['이 스냅샷에는 AI별 추천 목록이 없어 비교를 만들지 않았어요.'])];

  root.replaceChildren(
    el('section', { class: 'ai-report', 'aria-labelledby': 'ai-report-title' }, [
      el('div', { class: 'ai-report-head' }, [
        el('p', { class: 'overline' }, ['AI별 발볼 추천 비교']),
        el('h2', { class: 'ai-report-title', id: 'ai-report-title' }, ['AI마다 발볼 넓은 사이즈가 확인된 비율은?']),
        el('p', { class: 'ai-report-lede' }, [
          el('span', {}, [`AI가 추천한 러닝화 ${d.totalModels}개 안에서, 각 AI가 부른 모델 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이에요. `]),
          weekBadgeEl(snapshot.meta),
        ]),
      ]),
      ...body,
      el('p', { class: 'ai-report-source' }, [
        '출처: ',
        el('a', { class: 'inline-link', href: GENRANK_RUNNING_CATEGORY_URL, target: '_blank', rel: 'noopener noreferrer' }, [
          'GenRank.com',
          el('span', { 'aria-hidden': 'true' }, [' ↗']),
        ]),
        ` · ${d.weekBadge} 측정 · 러닝화 질문 ${snapshot.stats?.shoeQuestionCount ?? 6}개 답변 ${snapshot.stats?.shoeAnswers ?? 36}편의 모델 언급을 직접 셈 · 각 숫자를 누르면 그 AI의 답변을 볼 수 있어요`,
      ]),
    ]),
  );
}
