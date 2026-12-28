/**
 * 데이터 옆에 바로 붙이는 GenRank.com 원문 링크 — 수치 카드·성적표·브랜드 비교·모델 행의
 * 숫자 한 줄 옆에서 그 숫자를 만든 GenRank 질문·모델 페이지로 바로 간다.
 * 주소는 모두 스냅샷(questions[].url · models[].url)과 GenRank 공개 카테고리 주소에서만 가져온다.
 */

import type { Snapshot } from '../data/types';
import { GENRANK_RUNNING_CATEGORY_URL, footEvidenceTier } from '../../scripts/lib/page-meta.mjs';

export const GENRANK_FASHION_CATEGORY_URL = 'https://www.genrank.com/ko-kr/c/products-fashion-shoes';

export interface GenrankLinkItem {
  label: string;
  url: string;
  /** 있으면 함께 보여 줄 개수(예: 6/6) */
  countText?: string;
}

/** 링크 글자용 짧은 질문 이름 — 끝의 ' 추천해 줘'·물음표를 떼고 길면 줄인다. */
export function questionShortLabel(text: string): string {
  const cleaned = String(text ?? '')
    .replace(/\s*추천해\s*줘\s*$/, '')
    .replace(/\?+\s*$/, '')
    .trim();
  if (cleaned.length <= 14) return cleaned;
  return `${cleaned.slice(0, 13).trimEnd()}…`;
}

function questionsById(snapshot: Snapshot): Map<string, Snapshot['questions'][number]> {
  const map = new Map<string, Snapshot['questions'][number]>();
  for (const q of snapshot.questions ?? []) {
    if (q.id) map.set(q.id, q);
    if (q.slug) map.set(q.slug, q);
  }
  return map;
}

function shoeQuestions(snapshot: Snapshot) {
  return (snapshot.questions ?? []).filter((q) => (q.role ?? 'shoe') === 'shoe');
}

/**
 * '발볼 언급 답'(wide) 또는 '2E·4E 폭 표기 답'(grade)을 질문별로 나눈 링크 목록.
 * 개수는 스냅샷 answers(답변별 wideMention·gradeMention)에서 직접 센다 — 통계와 같은 원천이다.
 */
export function questionCountLinks(snapshot: Snapshot, kind: 'wide' | 'grade'): GenrankLinkItem[] {
  const answers = Array.isArray(snapshot.answers) ? snapshot.answers : [];
  const items: GenrankLinkItem[] = [];
  for (const q of shoeQuestions(snapshot)) {
    const own = answers.filter((a) => a.questionId === q.id);
    const total = own.length || q.responsesTotal || 0;
    const count = own.filter((a) => (kind === 'wide' ? a.wideMention : a.gradeMention)).length;
    if (count <= 0 || !q.url || total <= 0) continue;
    items.push({ label: questionShortLabel(q.text), url: q.url, countText: `${count}/${total}` });
  }
  return items;
}

/** 이 AI가 답한 러닝화 질문의 GenRank 원문 링크 — AI 성적표 한 줄 옆에 붙인다. */
export function aiQuestionLinks(snapshot: Snapshot, aiId: string): GenrankLinkItem[] {
  const answers = Array.isArray(snapshot.answers) ? snapshot.answers : [];
  const byId = questionsById(snapshot);
  const seen = new Set<string>();
  const items: GenrankLinkItem[] = [];
  for (const a of answers) {
    if (a.aiId !== aiId || seen.has(a.questionId)) continue;
    const q = byId.get(a.questionId);
    if (!q?.url) continue;
    seen.add(a.questionId);
    items.push({ label: questionShortLabel(q.text), url: q.url });
  }
  return items;
}

/** 모델이 언급된 질문들의 GenRank 원문 링크 — 모델 행 옆에 붙인다. */
export function modelQuestionLinks(snapshot: Snapshot, questionIds: readonly string[]): GenrankLinkItem[] {
  const byId = questionsById(snapshot);
  const seen = new Set<string>();
  const items: GenrankLinkItem[] = [];
  for (const id of questionIds ?? []) {
    if (seen.has(id)) continue;
    const q = byId.get(id);
    if (!q?.url) continue;
    seen.add(id);
    items.push({ label: questionShortLabel(q.text), url: q.url });
  }
  return items;
}

/** 남성 2E 기준으로 발볼 넓은 사이즈가 확인된 모델의 GenRank 모델 페이지 링크. */
export function confirmedModelLinks(snapshot: Snapshot): GenrankLinkItem[] {
  const items: GenrankLinkItem[] = [];
  for (const m of snapshot.models ?? []) {
    const hasOptions = (m.wide?.options ?? []).some((o) => String(o).trim().length > 0);
    if (!hasOptions) continue;
    const tier = footEvidenceTier(m.wide, 'men', 'wide');
    if (tier !== 'official' && tier !== 'retailer' && tier !== 'past_record') continue;
    if (!m.url) continue;
    items.push({ label: m.name, url: m.url });
  }
  return items;
}

/** 브랜드 비교 한 줄 옆의 GenRank 모델 원문 링크 — 그 브랜드 모델들의 GenRank 페이지. */
export function brandModelLinks(models: ReadonlyArray<{ name: string; url?: string }>): GenrankLinkItem[] {
  const items: GenrankLinkItem[] = [];
  for (const m of models ?? []) {
    if (!m?.url) continue;
    items.push({ label: m.name, url: m.url });
  }
  return items;
}

/**
 * 03 구매 전 꼭 확인할 것 — 사실(fact) 하나하나에 그 수치를 만든 GenRank 원문 링크를 붙인다.
 *   u1: 발볼 언급 답 27/36 → 질문별 개수 링크
 *   u2: 2E·4E 폭 표기 답 → 질문별 개수 링크
 *   u3: 발볼 질문 답변 6편 → 발볼 질문 페이지
 *   u4: 러닝화 121개 ↔ 발볼 37개 교집합 → 러닝화 카테고리 + 발볼 질문
 *   u5: 러닝화 질문 6개 중 발볼 질문 0개 → 러닝화 질문 6개 페이지
 *   u6: '러닝화 × 발볼' 질문 0개 → 러닝화·신발 카테고리
 */
export function unspokenLinks(snapshot: Snapshot, factId: string): GenrankLinkItem[] {
  const wideQ = (snapshot.questions ?? []).find((q) => q.role === 'wide');
  switch (factId) {
    case 'u1':
      return questionCountLinks(snapshot, 'wide');
    case 'u2':
      return questionCountLinks(snapshot, 'grade');
    case 'u3':
      return wideQ?.url ? [{ label: questionShortLabel(wideQ.text), url: wideQ.url }] : [];
    case 'u4':
      return [
        { label: 'GenRank.com 러닝화 카테고리', url: GENRANK_RUNNING_CATEGORY_URL },
        ...(wideQ?.url ? [{ label: questionShortLabel(wideQ.text), url: wideQ.url }] : []),
      ];
    case 'u5':
      return shoeQuestions(snapshot)
        .filter((q) => q.url)
        .map((q) => ({ label: questionShortLabel(q.text), url: q.url }));
    case 'u6':
      return [
        { label: '러닝화 및 러닝 장비', url: GENRANK_RUNNING_CATEGORY_URL },
        { label: '신발 및 스니커즈', url: GENRANK_FASHION_CATEGORY_URL },
      ];
    default:
      return [];
  }
}
