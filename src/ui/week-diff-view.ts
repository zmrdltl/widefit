/**
 * '지난주 변화' 탭 — 지난주(2026-52주)와 이번 주(2026-53주) AI 추천이 어떻게 바뀌었는지 보여 준다.
 *
 * 숫자는 모두 `diffWeeks()`가 두 스냅샷에서 계산한 값만 쓴다 — 이 파일에 숫자를 하드코딩하지 않는다.
 * 비교할 이전 주가 없으면 빈 안내만 남긴다(다음 주가 쌓이면 자동으로 채워진다).
 */

import type { RateChange, WeekDiff } from '../lib/week-diff';
import { GENRANK_RUNNING_CATEGORY_URL } from '../../scripts/lib/page-meta.mjs';
import { el } from './dom';
import { weekBadgeText } from './week-badge';

/** 비율 변화 한 줄의 값 — `3/6 50% → 2/6 33%` */
export function rateValueText(rate: RateChange): string {
  if (!rate.comparable) return '비교할 답이 없어요';
  return `${rate.prevCount}/${rate.prevTotal} ${rate.prevPct}% → ${rate.currCount}/${rate.currTotal} ${rate.currPct}%`;
}

/** 증감 칩 — `▲ 3%포인트` · `▼ 2개` · `— 그대로` */
export function deltaChip(delta: number, unit: string): HTMLElement {
  if (delta === 0) return el('span', { class: 'wd-delta is-same' }, ['— 그대로']);
  const up = delta > 0;
  return el('span', { class: `wd-delta ${up ? 'is-up' : 'is-down'}` }, [
    el('span', { 'aria-hidden': 'true' }, [up ? '▲ ' : '▼ ']),
    `${Math.abs(delta)}${unit}`,
    el('span', { class: 'sr-only' }, [up ? ' 올랐어요' : ' 내렸어요']),
  ]);
}

/** 실제 계산값으로만 만든 한 줄 요약. */
export function weekDiffInsight(diff: WeekDiff): string {
  const panel = diff.panelCount || 6;
  const m = diff.totalModels;
  const modelText =
    m.delta === 0
      ? `AI ${panel}곳 중 2곳 이상이 언급한 러닝화는 지난주와 같은 ${m.curr}개예요.`
      : `AI ${panel}곳 중 2곳 이상이 언급한 러닝화는 지난주 ${m.prev}개에서 이번 주 ${m.curr}개로 ${Math.abs(m.delta)}개 ${m.delta > 0 ? '늘었어요' : '줄었어요'}.`;

  const rateSentence = (label: string, r: RateChange): string => {
    if (!r.comparable) return '';
    if (r.deltaPct === 0) {
      return `${label} ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 지난주와 같았어요.`;
    }
    return `${label} ${r.prevCount}/${r.prevTotal}편(${r.prevPct}%)에서 ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 ${Math.abs(r.deltaPct)}%포인트 ${r.deltaPct > 0 ? '늘었어요' : '줄었어요'}.`;
  };

  const wideShift = diff.aiChanges.filter((r) => r.wide.comparable && r.wide.deltaPct !== 0);
  const gradeShift = diff.aiChanges.filter((r) => r.grade.comparable && r.grade.deltaPct !== 0);
  let aiText = '';
  if (diff.aiChanges.length > 0) {
    if (wideShift.length === 0 && gradeShift.length === 0) {
      aiText = `AI ${diff.aiChanges.length}곳은 두 비율 모두 지난주와 같았어요.`;
    } else {
      const changeText = (r: (typeof diff.aiChanges)[number], kind: 'wide' | 'grade') => {
        const x = r[kind];
        return `${r.name} ${x.deltaPct > 0 ? '▲' : '▼'} ${Math.abs(x.deltaPct)}%포인트(${x.prevPct}% → ${x.currPct}%)`;
      };
      const bits: string[] = [];
      if (wideShift.length > 0) bits.push(`발볼 언급률은 ${wideShift.map((r) => changeText(r, 'wide')).join(', ')}`);
      if (gradeShift.length > 0) bits.push(`2E·4E 폭 표기율은 ${gradeShift.map((r) => changeText(r, 'grade')).join(', ')}`);
      aiText = `AI별로 보면 ${bits.join(' · ')}로 바뀌었어요.`;
    }
  }

  return [
    modelText,
    rateSentence('러닝화 답변 중 발볼·넓은 사이즈를 말한 답은', diff.wideMention),
    rateSentence('2E·4E 폭 표기까지 말한 답은', diff.gradeMention),
    aiText,
  ]
    .filter((s) => s.length > 0)
    .join(' ');
}

export function weekDiffBasis(diff: WeekDiff): string {
  const panel = diff.panelCount || 6;
  const questions = diff.questionCount || 6;
  return `${diff.previous.edition}(${diff.previous.weekStart})와 ${diff.current.edition}(${diff.current.weekStart}) 자료를 같은 방법으로 세어 비교했어요. 발볼·2E·4E 비율은 러닝화 질문 ${questions}개에 달린 답변 ${diff.answersTotal}편을 AI별로 센 값이고(2E·4E 폭 표기에는 일반적인 폭 안내도 들어가요), 모델 수는 AI ${panel}곳 중 2곳 이상이 언급한 러닝화 수예요. 이 표본 밖의 AI 답변이나 신발 전체를 비교한 건 아니에요.`;
}

function statTile(label: string, prevValue: string, currValue: string, delta: number | null, unit: string): HTMLElement {
  const values =
    delta === null
      ? [el('span', { class: 'wd-stat-missing' }, ['비교할 자료가 없어요'])]
      : [
          el('span', { class: 'wd-stat-prev' }, [prevValue]),
          el('span', { class: 'wd-stat-arrow', 'aria-hidden': 'true' }, ['→']),
          el('b', { class: 'wd-stat-curr' }, [currValue]),
        ];
  return el('li', { class: 'wd-stat' }, [
    el('span', { class: 'wd-stat-label' }, [label]),
    el('span', { class: 'wd-stat-values' }, values),
    ...(delta === null ? [] : [deltaChip(delta, unit)]),
  ]);
}

function modelGroup(title: string, items: WeekDiff['entered'], isPrev: boolean): HTMLElement {
  const list =
    items.length === 0
      ? el('p', { class: 'wd-empty-note' }, ['없어요.'])
      : el(
          'ul',
          { class: 'wd-model-list' },
          items.map((m) =>
            el('li', { class: 'wd-model-item' }, [
              el('span', { class: 'wd-model-name' }, [m.name]),
              el('span', { class: 'wd-model-meta' }, [
                `${m.brand} · ${isPrev ? '지난주 ' : ''}AI ${m.aiCount}곳 언급`,
              ]),
            ]),
          ),
        );
  return el('div', { class: 'wd-model-group' }, [el('h3', { class: 'wd-model-head' }, [title]), list]);
}

function rateLine(label: string, rate: RateChange): HTMLElement {
  const children: Array<Node | string> = [
    el('span', { class: 'wd-rate-label' }, [label]),
    el('b', { class: 'wd-rate-value' }, [rateValueText(rate)]),
  ];
  if (rate.comparable) children.push(deltaChip(rate.deltaPct, '%포인트'));
  return el('div', { class: 'wd-rate' }, children);
}

export function mountWeekDiff(root: HTMLElement, diff: WeekDiff): void {
  const panel = diff.panelCount || 6;
  const m = diff.totalModels;
  const w = diff.wideMention;
  const g = diff.gradeMention;
  const answers = diff.answersTotal || w.currTotal;

  const stats = el('ul', { class: 'wd-stats', 'aria-label': '지난주와 이번 주 주요 수치' }, [
    statTile(
      `AI ${panel}곳 중 2곳 이상이 언급한 러닝화`,
      `${m.prev}개`,
      `${m.curr}개`,
      m.delta,
      '개',
    ),
    statTile(
      `러닝화 답변 ${answers}편 중 발볼·넓은 사이즈를 말한 답`,
      `${w.prevCount}/${w.prevTotal}편 ${w.prevPct}%`,
      `${w.currCount}/${w.currTotal}편 ${w.currPct}%`,
      w.comparable ? w.deltaPct : null,
      '%포인트',
    ),
    statTile(
      '그중 2E·4E 폭 표기까지 말한 답',
      `${g.prevCount}/${g.prevTotal}편 ${g.prevPct}%`,
      `${g.currCount}/${g.currTotal}편 ${g.currPct}%`,
      g.comparable ? g.deltaPct : null,
      '%포인트',
    ),
  ]);

  const modelCounts = el('ul', { class: 'wd-model-counts' }, [
    el('li', {}, [
      el('span', { class: 'wd-mc-label' }, ['새로 들어온 모델']),
      el('b', {}, [`${diff.entered.length}개`]),
    ]),
    el('li', {}, [el('span', { class: 'wd-mc-label' }, ['빠진 모델']), el('b', {}, [`${diff.dropped.length}개`])]),
    el('li', {}, [
      el('span', { class: 'wd-mc-label' }, ['그대로 남은 모델']),
      el('b', {}, [`${diff.keptCount}개`]),
    ]),
  ]);

  const modelDetails = el('details', { class: 'wd-model-details' }, [
    el('summary', {}, [`새로 들어온 모델 ${diff.entered.length}개 · 빠진 모델 ${diff.dropped.length}개 이름 보기`]),
    el('div', { class: 'wd-model-groups' }, [
      modelGroup(`새로 들어온 모델 ${diff.entered.length}개`, diff.entered, false),
      modelGroup(`빠진 모델 ${diff.dropped.length}개`, diff.dropped, true),
    ]),
  ]);

  const aiBlock =
    diff.aiChanges.length === 0 || diff.answersTotal === 0
      ? el('p', { class: 'wd-ai-empty' }, ['이 자료에는 AI별 답변 근거가 없어 AI별 비율을 비교하지 않았어요.'])
      : el('div', { class: 'wd-ai' }, [
          el('h3', { class: 'wd-ai-title' }, [`AI ${diff.aiChanges.length}곳별로는 어떻게 바뀌었나요?`]),
          el(
            'ul',
            { class: 'wd-ai-list' },
            diff.aiChanges.map((row) =>
              el('li', { class: 'wd-ai-row', 'data-ai-id': row.aiId }, [
                el('div', { class: 'wd-ai-head' }, [
                  el('span', { class: 'wd-ai-name' }, [row.name]),
                  ...(row.provider ? [el('span', { class: 'wd-ai-provider' }, [row.provider])] : []),
                ]),
                rateLine('발볼·넓은 사이즈 언급', row.wide),
                rateLine('2E·4E 폭 표기', row.grade),
              ]),
            ),
          ),
        ]);

  root.replaceChildren(
    el('section', { class: 'week-diff', 'aria-labelledby': 'week-diff-title' }, [
      el('div', { class: 'week-diff-head' }, [
        el('p', { class: 'overline' }, ['지난주와 달라진 점']),
        el('h2', { class: 'week-diff-title', id: 'week-diff-title' }, [
          '지난주와 비교하면 AI 추천이 이렇게 바뀌었어요',
        ]),
        el('p', { class: 'week-diff-lede' }, [
          el('span', { class: 'wd-week' }, [
            weekBadgeText({ edition: diff.previous.edition, weekStart: diff.previous.weekStart }),
          ]),
          el('span', { class: 'wd-week-arrow', 'aria-hidden': 'true' }, ['→']),
          el('span', { class: 'wd-week is-current' }, [
            weekBadgeText({ edition: diff.current.edition, weekStart: diff.current.weekStart }),
          ]),
        ]),
      ]),
      stats,
      el('div', { class: 'wd-models' }, [modelCounts, modelDetails]),
      aiBlock,
      el('p', { class: 'week-diff-insight' }, [weekDiffInsight(diff)]),
      el('p', { class: 'week-diff-basis' }, [weekDiffBasis(diff)]),
      el('p', { class: 'week-diff-source' }, [
        '출처: ',
        el(
          'a',
          { class: 'inline-link', href: GENRANK_RUNNING_CATEGORY_URL, target: '_blank', rel: 'noopener noreferrer' },
          ['GenRank.com', el('span', { 'aria-hidden': 'true' }, [' ↗'])],
        ),
        ` · ${weekBadgeText({ edition: diff.previous.edition, weekStart: diff.previous.weekStart })} → ${weekBadgeText({ edition: diff.current.edition, weekStart: diff.current.weekStart })} 측정 · 두 주 자료를 직접 비교했어요`,
      ]),
    ]),
  );
}

/** 비교할 이전 주가 아직 없을 때(첫 주·샘플) 보여 주는 안내. */
export function mountWeekDiffUnavailable(root: HTMLElement, week: { edition: string; weekStart: string }): void {
  root.replaceChildren(
    el('section', { class: 'week-diff week-diff-empty', 'aria-labelledby': 'week-diff-title' }, [
      el('p', { class: 'overline' }, ['지난주와 달라진 점']),
      el('h2', { class: 'week-diff-title', id: 'week-diff-title' }, ['지난주와 비교할 자료가 아직 없어요']),
      el('p', { class: 'week-diff-basis' }, [
        `지금은 ${weekBadgeText(week)} 자료만 있어요. 다음 측정 주가 쌓이면 지난주와 달라진 점을 여기에서 보여 드려요.`,
      ]),
    ]),
  );
}
