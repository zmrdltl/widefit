/**
 * '지난주 변화' 탭 — 지난주(2026-52주)와 이번 주(2026-53주) AI 추천이 어떻게 바뀌었는지 보여 준다.
 *
 * 숫자는 모두 `diffWeeks()`가 두 스냅샷에서 계산한 값만 쓴다 — 이 파일에 숫자를 하드코딩하지 않는다.
 * 비교할 이전 주가 없으면 빈 안내만 남긴다(다음 주가 쌓이면 자동으로 채워진다).
 */

import type { RateChange, WeekDiff } from '../lib/week-diff';
import { previousWeekLabel } from '../lib/week-diff';
import { GENRANK_RUNNING_CATEGORY_URL } from '../../scripts/lib/page-meta.mjs';
import { el } from './dom';
import { weekBadgeText } from './week-badge';

/** 이전 측정 주를 부르는 말 — 7일 전이면 '지난주', 아니면 '직전 측정 주(N일 전)' */
function prevLabelOf(diff: WeekDiff): string {
  return previousWeekLabel(diff.previous, diff.current);
}

/** 7일 간격인지 — 아니면 측정이 빠진 것이라 '지난주'라고 부르지 않는다. */
export function isAdjacentWeek(diff: WeekDiff): boolean {
  return diff.dayGap === 7;
}

/** 탭 이름 — 7일 간격이면 '지난주 변화', 아니면 '직전 측정 주 변화'. */
export function weekDiffTabText(diff: WeekDiff): string {
  return isAdjacentWeek(diff) ? '지난주 변화' : '직전 측정 주 변화';
}

/** 패널 위 작은 제목 — 7일 간격이면 '지난주와 달라진 점', 아니면 '직전 측정 주와 달라진 점'. */
export function weekDiffOverline(diff: WeekDiff): string {
  return isAdjacentWeek(diff) ? '지난주와 달라진 점' : '직전 측정 주와 달라진 점';
}

/** 패널 제목 */
export function weekDiffTitle(diff: WeekDiff): string {
  return isAdjacentWeek(diff)
    ? '지난주와 비교하면 AI 추천이 이렇게 바뀌었어요'
    : '직전 측정 주와 비교하면 AI 추천이 이렇게 바뀌었어요';
}

/** 두 주의 측정 기준(방법론) 표시 — 다르면 변경, 같으면 동일 기준. 버전이 없으면 빈 문자열. */
export function methodologyNote(diff: WeekDiff): string {
  const p = diff.previous.methodologyVersion;
  const c = diff.current.methodologyVersion;
  if (!p || !c) return '';
  return p === c ? `측정 기준 ${c} 동일` : `측정 기준 ${p} → ${c} 변경`;
}

/** 모델 이름 비교 안내 — 표기만 다른 신발이 새로·빠진 모델로 따로 잡힐 수 있음을 밝힌다. */
export const MODEL_NAME_NOTE = '출처에 적힌 이름 기준이라 표기가 달라진 신발(예: 클리프턴/클리프톤)도 따로 잡힐 수 있어요.';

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
  const prevLabel = prevLabelOf(diff);
  const m = diff.totalModels;
  const modelText =
    m.delta === 0
      ? `AI가 추천한 러닝화는 ${prevLabel}와 같은 ${m.curr}개예요.`
      : `AI가 추천한 러닝화는 ${prevLabel} ${m.prev}개에서 이번 주 ${m.curr}개로 ${Math.abs(m.delta)}개 ${m.delta > 0 ? '늘었어요' : '줄었어요'}.`;

  const rateSentence = (label: string, r: RateChange): string => {
    if (!r.comparable) return '';
    if (r.deltaPct === 0) {
      return `${label} ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 ${prevLabel}와 같았어요.`;
    }
    return `${label} ${r.prevCount}/${r.prevTotal}편(${r.prevPct}%)에서 ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 ${Math.abs(r.deltaPct)}%포인트 ${r.deltaPct > 0 ? '늘었어요' : '줄었어요'}.`;
  };

  // 비교 가능한 쌍(두 주 모두 답변이 있는 AI)만 집계하고, 비교할 수 없는 AI는 미확인으로 밝힌다.
  const comparable = diff.aiChanges.filter((r) => r.wide.comparable && r.grade.comparable);
  const missing = diff.aiChanges.length - comparable.length;
  const wideShift = comparable.filter((r) => r.wide.deltaPct !== 0);
  const gradeShift = comparable.filter((r) => r.grade.deltaPct !== 0);
  const missingNote = missing > 0 ? ` 나머지 ${missing}곳은 이전 주 답이 없어 미확인으로 남겼어요.` : '';
  let aiText = '';
  if (diff.aiChanges.length > 0) {
    if (comparable.length === 0) {
      aiText = '이전 주 AI별 답이 없어 변화를 확인하지 못했어요.';
    } else if (wideShift.length === 0 && gradeShift.length === 0) {
      aiText =
        missing > 0
          ? `비교 가능한 ${comparable.length}곳은 두 비율 모두 ${prevLabel}와 같았어요.${missingNote}`
          : `AI별로 보면 두 비율 모두 ${prevLabel}와 같았어요.`;
    } else {
      const changeText = (r: (typeof diff.aiChanges)[number], kind: 'wide' | 'grade') => {
        const x = r[kind];
        return `${r.name} ${x.deltaPct > 0 ? '▲' : '▼'} ${Math.abs(x.deltaPct)}%포인트(${x.prevPct}% → ${x.currPct}%)`;
      };
      const bits: string[] = [];
      if (wideShift.length > 0) bits.push(`발볼 언급률은 ${wideShift.map((r) => changeText(r, 'wide')).join(', ')}`);
      if (gradeShift.length > 0) bits.push(`2E·4E 폭 표기율은 ${gradeShift.map((r) => changeText(r, 'grade')).join(', ')}`);
      const lead = missing > 0 ? `비교 가능한 ${comparable.length}곳 기준으로 보면` : 'AI별로 보면';
      aiText = `${lead} ${bits.join(' · ')}로 바뀌었어요.${missingNote}`;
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
  const questions = diff.questionCount || 6;
  const prevMethod = diff.previous.methodologyVersion;
  const currMethod = diff.current.methodologyVersion;
  const methodSentence =
    prevMethod && currMethod && prevMethod !== currMethod
      ? `두 주의 측정 기준이 바뀌었어요(${prevMethod} → ${currMethod}). 두 주 차이에 기준 변경이 섞여 있을 수 있어요. `
      : currMethod
        ? `두 주 모두 측정 기준 ${currMethod} 기준으로 세었어요. `
        : '';
  return `${diff.previous.edition}(${diff.previous.weekStart})와 ${diff.current.edition}(${diff.current.weekStart}) 자료를 같은 항목으로 세어 비교했어요. ${methodSentence}발볼·2E·4E 비율은 러닝화 질문 ${questions}개에 달린 답변 ${diff.answersTotal}편을 AI별로 센 값이고(2E·4E 폭 표기에는 일반적인 폭 안내도 들어가요), 모델 수는 AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 수예요. ${MODEL_NAME_NOTE} 이 표본 밖의 AI 답변이나 신발 전체를 비교한 건 아니에요.`;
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

function modelGroup(title: string, items: WeekDiff['entered'], isPrev: boolean, prevLabel: string): HTMLElement {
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
                `${m.brand} · ${isPrev ? `${prevLabel} ` : ''}추천 ${m.aiCount}회`,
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
  const prevLabel = prevLabelOf(diff);
  const methodNote = methodologyNote(diff);
  const m = diff.totalModels;
  const w = diff.wideMention;
  const g = diff.gradeMention;
  const answers = diff.answersTotal || w.currTotal;

  const stats = el('ul', { class: 'wd-stats', 'aria-label': `${prevLabel}와 이번 주 주요 수치` }, [
    statTile(
      `AI가 추천한 러닝화`,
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

  const modelNote = el('p', { class: 'wd-model-note' }, [MODEL_NAME_NOTE]);

  const modelDetails = el('details', { class: 'wd-model-details' }, [
    el('summary', {}, [`새로 들어온 모델 ${diff.entered.length}개 · 빠진 모델 ${diff.dropped.length}개 이름 보기`]),
    el('div', { class: 'wd-model-groups' }, [
      modelGroup(`새로 들어온 모델 ${diff.entered.length}개`, diff.entered, false, prevLabel),
      modelGroup(`빠진 모델 ${diff.dropped.length}개`, diff.dropped, true, prevLabel),
    ]),
  ]);

  const aiBlock =
    diff.aiChanges.length === 0 || diff.answersTotal === 0
      ? el('p', { class: 'wd-ai-empty' }, ['이 자료에는 AI별 답변 근거가 없어 AI별 비율을 비교하지 않았어요.'])
      : el('div', { class: 'wd-ai' }, [
          el('h3', { class: 'wd-ai-title' }, ['AI별로는 어떻게 바뀌었나요?']),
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
        el('p', { class: 'overline' }, [weekDiffOverline(diff)]),
        el('h2', { class: 'week-diff-title', id: 'week-diff-title' }, [weekDiffTitle(diff)]),
        el('p', { class: 'week-diff-lede' }, [
          el('span', { class: 'wd-week' }, [
            weekBadgeText({ edition: diff.previous.edition, weekStart: diff.previous.weekStart }),
          ]),
          el('span', { class: 'wd-week-arrow', 'aria-hidden': 'true' }, ['→']),
          el('span', { class: 'wd-week is-current' }, [
            weekBadgeText({ edition: diff.current.edition, weekStart: diff.current.weekStart }),
          ]),
        ]),
        ...(methodNote ? [el('p', { class: 'wd-method', 'data-method-note': methodNote }, [methodNote])] : []),
      ]),
      stats,
      el('div', { class: 'wd-models' }, [modelCounts, modelNote, modelDetails]),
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
