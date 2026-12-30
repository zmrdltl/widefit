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

/**
 * 두 주의 측정 기준(방법론) 표시 — 다르면 변경, 같으면 동일 기준.
 * 한쪽이라도 버전이 비어 있으면 '동일'이라고 단정하지 않고 어느 쪽이 미확인인지 밝힌다.
 */
export function methodologyNote(diff: WeekDiff): string {
  const p = diff.previous.methodologyVersion;
  const c = diff.current.methodologyVersion;
  if (!p && !c) return '두 주 모두 기준 미확인';
  if (!p) return '이전 주 기준 미확인';
  if (!c) return '이번 주 기준 미확인';
  return p === c ? `측정 기준 ${c} 동일` : `측정 기준 ${p} → ${c} 변경`;
}

/** 모델 이름 비교 안내 — 표기만 다른 신발이 새로·빠진 모델로 따로 잡힐 수 있음을 밝힌다. */
export const MODEL_NAME_NOTE = '출처에 적힌 이름 기준이라 표기가 달라진 신발(예: 클리프턴/클리프톤)도 따로 잡힐 수 있어요.';

/**
 * 비율을 비교할 수 없을 때 이유 — 지난주 답이 없는지, 이번 주 답이 없는지, 두 주 모두 없는지 구분한다.
 * 두 주 모두 답이 있는데 비교 불가로 표시된 예외만 일반 문구로 남긴다.
 */
export function rateMissingText(rate: RateChange, prevLabel = '지난주'): string {
  if (rate.comparable) return '';
  const noPrev = rate.prevTotal === 0;
  const noCurr = rate.currTotal === 0;
  if (noPrev && noCurr) return '두 주 모두 답이 없어요';
  if (noPrev) return `${prevLabel} 답이 없어 비교할 수 없어요`;
  if (noCurr) return '이번 주 답이 없어 비교할 수 없어요';
  return '비교할 자료가 없어요';
}

/** 비율 변화 한 줄의 값 — `3/6 50% → 2/6 33%`. 비교 불가면 어느 쪽 답이 없는지 밝힌다. */
export function rateValueText(rate: RateChange, prevLabel = '지난주'): string {
  if (rate.comparable) {
    return `${rate.prevCount}/${rate.prevTotal} ${rate.prevPct}% → ${rate.currCount}/${rate.currTotal} ${rate.currPct}%`;
  }
  const noPrev = rate.prevTotal === 0;
  const noCurr = rate.currTotal === 0;
  if (noPrev && noCurr) return '두 주 모두 답이 없어요';
  if (noPrev) return `${prevLabel} 답이 없어요 · 이번 주 ${rate.currCount}/${rate.currTotal} ${rate.currPct}%`;
  if (noCurr) return `이번 주 답이 없어요 · ${prevLabel} ${rate.prevCount}/${rate.prevTotal} ${rate.prevPct}%`;
  return '비교할 답이 없어요';
}

/** 비교할 수 없는 AI가 왜 빠졌는지 — 지난주/이번 주/두 주 모두를 구분해 적는다. */
function missingBreakdownNote(prevLabel: string, total: number, noPrev: number, noCurr: number, noBoth: number): string {
  const kinds = [noPrev > 0, noCurr > 0, noBoth > 0].filter(Boolean).length;
  if (kinds === 1) {
    const reason = noPrev > 0 ? `${prevLabel} 답이` : noCurr > 0 ? '이번 주 답이' : '두 주 모두 답이';
    return `나머지 ${total}곳은 ${reason} 없어 미확인으로 남겼어요.`;
  }
  const parts: string[] = [];
  if (noPrev > 0) parts.push(`${prevLabel} 답 ${noPrev}곳`);
  if (noCurr > 0) parts.push(`이번 주 답 ${noCurr}곳`);
  if (noBoth > 0) parts.push(`두 주 모두 답 ${noBoth}곳`);
  return `나머지 ${total}곳은 ${parts.join('·')}이 없어 미확인으로 남겼어요.`;
}

/** 비교 가능한 AI가 하나도 없을 때 — 어느 쪽 답이 없는지 구분한다. */
function noComparableText(prevLabel: string, total: number, noPrev: number, noCurr: number, noBoth: number): string {
  if (noBoth === total) return '두 주 모두 AI별 답이 없어 변화를 확인하지 못했어요.';
  if (noPrev === total) return `${prevLabel} AI별 답이 없어 변화를 확인하지 못했어요.`;
  if (noCurr === total) return '이번 주 AI별 답이 없어 변화를 확인하지 못했어요.';
  return '두 주를 함께 비교할 수 있는 AI가 없어 변화를 확인하지 못했어요.';
}

/** 비율을 소수 첫째 자리까지 — 5/36 → 13.9, 6/36 → 16.7 (정수 14%·17%와 달리 1건 차이를 그대로 보여 준다). */
export function pctOneDecimal(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/**
 * 답변 수가 적은(50편 이하) 두 주 표본인가.
 * 이런 표본에서는 비율이 몇 %포인트 움직여도 실제로는 답 1건이 늘고 준 것이라
 * '추세·개선'이 아니라 '1건 증가(13.9%→16.7%, 표본 36편·2주라 추세 단정 불가)'로 적는다(Dots r2 지적).
 */
export function isSmallSampleRate(r: RateChange): boolean {
  return r.prevTotal > 0 && r.currTotal > 0 && Math.min(r.prevTotal, r.currTotal) <= 50;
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
      // 분모(답변 수)가 다르면 이번 주 값만 보여 주면 오해하므로 양쪽 개수·분모를 함께 적는다.
      if (r.prevTotal !== r.currTotal) {
        return `${label} ${r.prevCount}/${r.prevTotal}편(${r.prevPct}%)에서 ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로, 비율은 ${prevLabel}와 같았어요.`;
      }
      return `${label} ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 ${prevLabel}와 같았어요.`;
    }
    const countDelta = r.currCount - r.prevCount;
    const countText = countDelta === 0 ? '건수는 같고' : `${Math.abs(countDelta)}건 ${countDelta > 0 ? '증가' : '감소'}`;
    if (isSmallSampleRate(r)) {
      const minSample = Math.min(r.prevTotal, r.currTotal);
      return `${label} ${r.prevCount}/${r.prevTotal}편 → ${r.currCount}/${r.currTotal}편: ${countText}(${pctOneDecimal(r.prevCount, r.prevTotal)}%→${pctOneDecimal(r.currCount, r.currTotal)}%, 표본 ${minSample}편·2주라 추세 단정 불가).`;
    }
    return `${label} ${r.prevCount}/${r.prevTotal}편(${r.prevPct}%)에서 ${r.currCount}/${r.currTotal}편(${r.currPct}%)으로 ${Math.abs(r.deltaPct)}%포인트 ${r.deltaPct > 0 ? '늘었어요' : '줄었어요'} (${countText}).`;
  };

  // 비교 가능한 쌍(두 주 모두 답변이 있는 AI)만 집계하고, 비교할 수 없는 AI는 어느 쪽 답이 없는지 밝힌다.
  const comparable = diff.aiChanges.filter((r) => r.wide.comparable && r.grade.comparable);
  const missingRows = diff.aiChanges.filter((r) => !(r.wide.comparable && r.grade.comparable));
  const missing = missingRows.length;
  const noPrevOnly = missingRows.filter((r) => r.wide.prevTotal === 0 && r.wide.currTotal > 0).length;
  const noCurrOnly = missingRows.filter((r) => r.wide.prevTotal > 0 && r.wide.currTotal === 0).length;
  const noBoth = missingRows.filter((r) => r.wide.prevTotal === 0 && r.wide.currTotal === 0).length;
  const wideShift = comparable.filter((r) => r.wide.deltaPct !== 0);
  const gradeShift = comparable.filter((r) => r.grade.deltaPct !== 0);
  const missingNote = missing > 0 ? ` ${missingBreakdownNote(prevLabel, missing, noPrevOnly, noCurrOnly, noBoth)}` : '';
  let aiText = '';
  if (diff.aiChanges.length > 0) {
    if (comparable.length === 0) {
      aiText = noComparableText(prevLabel, diff.aiChanges.length, noPrevOnly, noCurrOnly, noBoth);
    } else if (wideShift.length === 0 && gradeShift.length === 0) {
      aiText =
        missing > 0
          ? `비교 가능한 ${comparable.length}곳은 두 비율 모두 ${prevLabel}와 같았어요.${missingNote}`
          : `AI별로 보면 두 비율 모두 ${prevLabel}와 같았어요.`;
    } else {
      const changeText = (r: (typeof diff.aiChanges)[number], kind: 'wide' | 'grade') => {
        const x = r[kind];
        const dc = x.currCount - x.prevCount;
        if (isSmallSampleRate(x)) {
          const deltaText = dc === 0 ? '건수는 그대로' : `${Math.abs(dc)}건 ${dc > 0 ? '증가' : '감소'}`;
          return `${r.name} ${dc > 0 ? '▲' : '▼'} ${deltaText}(${x.prevCount}/${x.prevTotal} ${pctOneDecimal(x.prevCount, x.prevTotal)}% → ${x.currCount}/${x.currTotal} ${pctOneDecimal(x.currCount, x.currTotal)}%, 표본 ${x.currTotal}편·2주라 추세 단정 불가)`;
        }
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
  const currQuestions = diff.questionCount || 6;
  // 이전 주 질문 수를 모를 때(질문 목록 없는 스냅샷)는 이번 주와 같다고 보고 기존 문구를 유지한다.
  const prevQuestions = diff.prevQuestionCount || currQuestions;
  const prevMethod = diff.previous.methodologyVersion;
  const currMethod = diff.current.methodologyVersion;
  let methodSentence: string;
  if (prevMethod && currMethod) {
    methodSentence =
      prevMethod !== currMethod
        ? `두 주의 측정 기준이 바뀌었어요(${prevMethod} → ${currMethod}). 두 주 차이에 기준 변경이 섞여 있을 수 있어요. `
        : `두 주 모두 측정 기준 ${currMethod} 기준으로 세었어요. `;
  } else if (!prevMethod && !currMethod) {
    methodSentence = '두 주 모두 측정 기준을 확인하지 못해 두 주 기준이 같은지 비교할 수 없어요. ';
  } else if (!prevMethod) {
    methodSentence = `이전 주 기준 미확인(이번 주 ${currMethod}). 두 주 측정 기준이 같은지 확인할 수 없어요. `;
  } else {
    methodSentence = `이번 주 기준 미확인(이전 주 ${prevMethod}). 두 주 측정 기준이 같은지 확인할 수 없어요. `;
  }
  const prevAnswers = diff.wideMention.prevTotal;
  const currAnswers = diff.wideMention.currTotal;
  let answersClause: string;
  if (prevQuestions !== currQuestions) {
    // 질문 수가 주마다 다르면 이번 주 질문 수를 이전 주 답변에 붙이면 틀리므로 각 주 질문 수·답변 수를 따로 적는다.
    answersClause = `러닝화 질문 ${prevQuestions}개·답변 ${prevAnswers}편 → 질문 ${currQuestions}개·답변 ${currAnswers}편으로 달라 각 주 답변 수를 분모로 따로 센 값이고`;
  } else if (prevAnswers === currAnswers) {
    answersClause = `러닝화 질문 ${currQuestions}개에 달린 답변 ${currAnswers}편을 AI별로 센 값이고`;
  } else {
    answersClause = `러닝화 질문 ${currQuestions}개에 달린 답변이 ${prevAnswers}편 → ${currAnswers}편으로 달라 각 주 답변 수를 분모로 따로 센 값이고`;
  }
  return `${diff.previous.edition}(${diff.previous.weekStart})와 ${diff.current.edition}(${diff.current.weekStart}) 자료를 같은 항목으로 세어 비교했어요. ${methodSentence}발볼·2E·4E 비율은 ${answersClause}(2E·4E 폭 표기에는 일반적인 폭 안내도 들어가요), 모델 수는 AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 수예요. ${MODEL_NAME_NOTE} 이 표본 밖의 AI 답변이나 신발 전체를 비교한 건 아니에요. 이 2주는 표본이 작아(러닝화 질문 ${currQuestions}개·답변 ${currAnswers}편, AI별 답변 ${currAnswers > 0 && diff.aiChanges.length > 0 ? Math.round(currAnswers / diff.aiChanges.length) : currAnswers}편 안팎) 비율 차이를 추세로 단정하지 않아요.`;
}

function statTile(label: string, prevValue: string, currValue: string, delta: number | null, unit: string, missingText = '비교할 자료가 없어요'): HTMLElement {
  const values =
    delta === null
      ? [el('span', { class: 'wd-stat-missing' }, [missingText])]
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

function rateDeltaChip(rate: RateChange): HTMLElement {
  // 표본이 작으면 %포인트 대신 실제 건수 증감을 보여 준다(1건 차이를 3%포인트 상승처럼 보이지 않게).
  if (isSmallSampleRate(rate)) return deltaChip(rate.currCount - rate.prevCount, '건');
  return deltaChip(rate.deltaPct, '%포인트');
}

function rateLine(label: string, rate: RateChange, prevLabel: string): HTMLElement {
  const children: Array<Node | string> = [
    el('span', { class: 'wd-rate-label' }, [label]),
    el('b', { class: 'wd-rate-value' }, [rateValueText(rate, prevLabel)]),
  ];
  if (rate.comparable) children.push(rateDeltaChip(rate));
  return el('div', { class: 'wd-rate' }, children);
}

export function mountWeekDiff(root: HTMLElement, diff: WeekDiff): void {
  const prevLabel = prevLabelOf(diff);
  const methodNote = methodologyNote(diff);
  const m = diff.totalModels;
  const w = diff.wideMention;
  const g = diff.gradeMention;
  // 답변 수(분모)가 두 주에 같을 때만 수치 카드 제목에 분모를 적는다. 다르면 값 줄이 이미 양쪽 분모를 보여 준다.
  const answersLabel =
    w.prevTotal === w.currTotal && w.currTotal > 0
      ? `러닝화 답변 ${w.currTotal}편 중 발볼·넓은 사이즈를 말한 답`
      : '러닝화 답변 중 발볼·넓은 사이즈를 말한 답';

  const stats = el('ul', { class: 'wd-stats', 'aria-label': `${prevLabel}와 이번 주 주요 수치` }, [
    statTile(
      `AI가 추천한 러닝화`,
      `${m.prev}개`,
      `${m.curr}개`,
      m.delta,
      '개',
    ),
    statTile(
      answersLabel,
      `${w.prevCount}/${w.prevTotal}편 ${w.prevPct}%`,
      `${w.currCount}/${w.currTotal}편 ${w.currPct}%`,
      w.comparable ? (isSmallSampleRate(w) ? w.currCount - w.prevCount : w.deltaPct) : null,
      w.comparable && isSmallSampleRate(w) ? '건' : '%포인트',
      rateMissingText(w, prevLabel),
    ),
    statTile(
      '그중 2E·4E 폭 표기까지 말한 답',
      `${g.prevCount}/${g.prevTotal}편 ${g.prevPct}%`,
      `${g.currCount}/${g.currTotal}편 ${g.currPct}%`,
      g.comparable ? (isSmallSampleRate(g) ? g.currCount - g.prevCount : g.deltaPct) : null,
      g.comparable && isSmallSampleRate(g) ? '건' : '%포인트',
      rateMissingText(g, prevLabel),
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
    diff.aiChanges.length === 0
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
                rateLine('발볼·넓은 사이즈 언급', row.wide, prevLabel),
                rateLine('2E·4E 폭 표기', row.grade, prevLabel),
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
