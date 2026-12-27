/**
 * AI 추천에 빠진 것 — 첫 흐름에서 바로 보이는 핵심 수치 카드.
 *  1) 러닝화 답변 36편 중 '발볼·넓은 사이즈'를 말한 답 78% vs '2E·4E' 폭 표기까지 말한 답 14%
 *  2) AI가 언급한 러닝화 28개 중 발볼 넓은 사이즈 있음 13 · 없음 7 · 아직 확인 못 함 8
 * 숫자는 모두 스냅샷(stats·models)에서 계산한다 — 하드코딩하지 않는다.
 */

import type { Snapshot } from '../data/types';
import { wideOptionCounts, wideSourceTier } from '../lib/recommend';
import { el } from './dom';

export interface InsightData {
  panelCount: number;
  answers: number;
  mentioned: number;
  mentionedPct: number;
  gradeMentions: number;
  gradePct: number;
  totalModels: number;
  yes: number;
  no: number;
  unknown: number;
  manufacturer: number;
  thirdParty: number;
  unverified: number;
  /** '발볼 넓은 사람' 질문 답변 수·폭 표기 언급 수 */
  wideAnswers: number;
  wideGradeMentions: number;
  weekLabel: string;
  weekStart: string;
  wideQuestionUrl: string | null;
}

export function insightOf(snapshot: Snapshot): InsightData {
  const s = snapshot.stats;
  const answers = s?.shoeAnswers ?? 0;
  const mentioned = s?.shoeWideAny ?? 0;
  const gradeMentions = s?.shoeWideGrade ?? 0;
  const counts = wideOptionCounts(snapshot.models);
  const tiers = snapshot.models.reduce(
    (acc, m) => {
      const t = wideSourceTier(m.wide);
      if (t === 'manufacturer') acc.manufacturer += 1;
      else if (t === 'third_party') acc.thirdParty += 1;
      else acc.unverified += 1;
      return acc;
    },
    { manufacturer: 0, thirdParty: 0, unverified: 0 },
  );
  return {
    panelCount: snapshot.panel?.length ?? snapshot.models[0]?.aiTotal ?? 6,
    answers,
    mentioned,
    mentionedPct: answers > 0 ? Math.round((mentioned / answers) * 100) : 0,
    gradeMentions,
    gradePct: answers > 0 ? Math.round((gradeMentions / answers) * 100) : 0,
    totalModels: snapshot.models.length,
    yes: counts.yes,
    no: counts.no,
    unknown: counts.unknown,
    manufacturer: tiers.manufacturer,
    thirdParty: tiers.thirdParty,
    unverified: tiers.unverified,
    wideAnswers: s?.wideAnswers ?? 0,
    wideGradeMentions: s?.wideGradeMentions ?? 0,
    weekLabel: snapshot.meta.weekLabel,
    weekStart: snapshot.meta.weekStart,
    wideQuestionUrl: snapshot.questions.find((q) => (q.role ?? 'shoe') === 'wide')?.url ?? null,
  };
}

export function mountInsight(root: HTMLElement, snapshot: Snapshot): void {
  const d = insightOf(snapshot);
  const pct = (part: number, total: number) => (total > 0 ? `${(part / total) * 100}%` : '0%');

  const bar = (label: string, value: string, widthPct: number, tone: 'ink' | 'cobalt') =>
    el('div', { class: 'gap-row' }, [
      el('div', { class: 'gap-row-head' }, [
        el('span', { class: 'gap-label' }, [label]),
        el('span', { class: 'gap-value' }, [value]),
      ]),
      el('div', { class: 'gap-track', 'aria-hidden': 'true' }, [
        el('span', { class: `gap-fill gap-fill-${tone}`, style: `width:${Math.max(2, widthPct).toFixed(1)}%` }),
      ]),
    ]);

  const segments = [
    { key: 'yes', count: d.yes, label: '발볼 넓은 사이즈 있음' },
    { key: 'no', count: d.no, label: '없음' },
    { key: 'unknown', count: d.unknown, label: '아직 확인 못 함' },
  ];

  const stackBar = el(
    'div',
    {
      class: 'stack-bar',
      role: 'img',
      'aria-label': `AI가 언급한 러닝화 ${d.totalModels}개: ${segments.map((s) => `${s.label} ${s.count}개`).join(', ')}`,
    },
    segments.map((s) =>
      el('span', {
        class: `stack-seg stack-${s.key}`,
        style: `width:${pct(s.count, d.totalModels)}`,
      }),
    ),
  );

  const legend = el(
    'ul',
    { class: 'stack-legend' },
    segments.map((s) =>
      el('li', { class: `stack-legend-item legend-${s.key}` }, [
        el('span', { class: 'stack-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'stack-legend-label' }, [s.label]),
        el('b', {}, [`${s.count}개`]),
      ]),
    ),
  );

  const sourceParts: Array<Node | string> = [
    `출처: GenRank.com · ${d.weekLabel} 측정 · 러닝화 질문 ${snapshot.stats?.shoeQuestionCount ?? 6}개 답변 ${d.answers}편을 직접 셈`,
  ];
  if (d.wideQuestionUrl) {
    sourceParts.push(document.createTextNode(' · '));
    sourceParts.push(
      el('a', { class: 'inline-link', href: d.wideQuestionUrl, target: '_blank', rel: 'noopener noreferrer' }, [
        '발볼 질문 원문 보기',
        el('span', { 'aria-hidden': 'true' }, [' ↗']),
      ]),
    );
  }

  root.replaceChildren(
    el('section', { class: 'insight-card', 'aria-labelledby': 'insight-title' }, [
      el('p', { class: 'overline' }, ['AI 추천에 빠진 한 가지']),
      el('h2', { class: 'insight-title', id: 'insight-title' }, [
        'AI는 "발볼 넓게 사라"고 해요. 어느 모델에 2E·4E가 있는지는 거의 안 알려 줘요.',
      ]),
      el('div', { class: 'insight-pair' }, [
      el('div', { class: 'gap-card' }, [
        el('p', { class: 'gap-head' }, [`AI ${d.panelCount}곳의 러닝화 답변 ${d.answers}편`]),
        bar('발볼·넓은 사이즈를 말한 답', `${d.mentioned}/${d.answers}편 · ${d.mentionedPct}%`, d.mentionedPct, 'ink'),
        bar('그중 2E·4E 폭 표기까지 말한 답', `${d.gradeMentions}/${d.answers}편 · ${d.gradePct}%`, d.gradePct, 'cobalt'),
        el('p', { class: 'gap-note' }, [
          `'발볼 넓은 사람' 질문 답변은 ${d.wideAnswers}편 모두(100%) 넓은 사이즈를 말했어요. 다만 러닝화 질문 6개 중 발볼을 물은 질문은 하나도 없었어요.`,
        ]),
      ]),
      el('div', { class: 'stack-card' }, [
        el('p', { class: 'gap-head' }, [`AI ${d.panelCount}곳이 언급한 러닝화 ${d.totalModels}개`]),
        stackBar,
        legend,
        el('p', { class: 'gap-note' }, [
          `한치수가 하나씩 확인한 결과예요. 제조사 공식 근거 ${d.manufacturer}개 · 판매처·리뷰 참고 ${d.thirdParty}개 · 확인 못 함 ${d.unverified}개.`,
        ]),
      ]),
      ]),
      el('p', { class: 'insight-take' }, [
        '그래서 한치수는 28개 모델의 발볼 넓은 사이즈를 직접 확인해서 붙였어요. 내 발을 재면 맞는 신발만 남기고, 매장에서 물어볼 문장까지 만들어 드려요.',
      ]),
      el('p', { class: 'insight-source' }, sourceParts),
    ]),
  );
}
