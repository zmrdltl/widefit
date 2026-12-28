/**
 * 답변 근거 드로어 — 인사이트 카드(28편·5편)와 AI 성적표의 숫자를 누르면
 * 그 숫자를 만든 실제 러닝화 답변 목록(AI 이름·질문·원문 발췌·언급 모델·GenRank.com 링크)을 연다.
 *
 * 숫자와 목록은 모두 스냅샷의 answers(답변 36편의 근거)에서 나온다 — 화면에서 새로 지어내지 않는다.
 */

import type { AnswerEvidence, RecommendationModel, Snapshot } from '../data/types';
import { EVIDENCE_TIER_LABELS, footEvidenceTier } from '../../scripts/lib/page-meta.mjs';
import { el } from './dom';
import { modelPagePath, questionPagePath } from '../lib/url-state';

export type AnswerFilter = { kind: 'wide' } | { kind: 'grade' } | { kind: 'ai'; aiId: string };

export interface EvidenceModelRef {
  name: string;
  slug: string;
  /** GenRank.com 모델 페이지 주소 */
  url: string;
  /** 이 앱 안의 모델 전용 주소 */
  appPath: string;
  /** 발볼 넓은 사이즈가 남성 2E 기준으로 확인된 모델인지 */
  wide: boolean;
  /** 근거 등급 이름 (제조사 공식 · 판매처 참고 · 과거 확인 · 확인 못 함 · 발볼 넓은 사이즈 없음) */
  tierLabel: string;
  /** 옵션 표기 (예: 2E · 4E · 와이드) — 없으면 빈 배열 */
  options: string[];
}

export interface EvidenceAnswerItem {
  aiId: string;
  aiName: string;
  provider: string;
  questionId: string;
  questionText: string;
  /** GenRank.com 질문 페이지 주소 */
  questionUrl: string;
  appQuestionPath: string;
  wideMention: boolean;
  gradeMention: boolean;
  excerpt: string;
  models: EvidenceModelRef[];
}

export interface EvidenceDrawerSpec {
  title: string;
  subtitle: string;
  items: EvidenceAnswerItem[];
  /** 아래쪽 출처 한 줄 */
  footNote?: string;
  /** 목록이 비었을 때 보여 줄 말 */
  emptyText?: string;
}

/** 발볼 넓은 사이즈가 확인된 등급인지 (남성 2E 기준: 제조사 공식 · 판매처 참고 · 과거 확인). */
export function isWideConfirmedTier(tier: string): boolean {
  return tier === 'official' || tier === 'retailer' || tier === 'past_record';
}

function modelRefOf(m: RecommendationModel): EvidenceModelRef {
  const slug = m.entitySlug ?? m.id;
  const tier = footEvidenceTier(m.wide, 'men', 'wide');
  return {
    name: m.name,
    slug,
    url: m.url,
    appPath: modelPagePath(slug),
    wide: isWideConfirmedTier(tier),
    tierLabel: EVIDENCE_TIER_LABELS[tier] ?? '확인 못 함',
    options: Array.isArray(m.wide?.options) ? m.wide.options : [],
  };
}

export function filterAnswers(snapshot: Snapshot, filter: AnswerFilter): AnswerEvidence[] {
  const answers = Array.isArray(snapshot.answers) ? snapshot.answers : [];
  if (filter.kind === 'wide') return answers.filter((a) => a.wideMention);
  if (filter.kind === 'grade') return answers.filter((a) => a.gradeMention);
  return answers.filter((a) => a.aiId === filter.aiId);
}

/** 필터에 맞는 답변을 화면용 항목으로 만든다. */
export function answerItemsOf(snapshot: Snapshot, filter: AnswerFilter): EvidenceAnswerItem[] {
  const panel = new Map((snapshot.panel ?? []).map((p) => [p.id, p]));
  const questions = new Map(snapshot.questions.map((q) => [q.id, q]));
  const models = new Map<string, RecommendationModel>();
  for (const m of snapshot.models) {
    if (m.entitySlug) models.set(m.entitySlug, m);
    models.set(m.id, m);
  }
  return filterAnswers(snapshot, filter).map((a) => {
    const ai = panel.get(a.aiId);
    const q = questions.get(a.questionId);
    return {
      aiId: a.aiId,
      aiName: ai?.name ?? a.aiId,
      provider: ai?.provider ?? '',
      questionId: a.questionId,
      questionText: q?.text ?? a.questionId,
      questionUrl: q?.url ?? '',
      appQuestionPath: questionPagePath(q?.slug ?? a.questionId),
      wideMention: a.wideMention,
      gradeMention: a.gradeMention,
      excerpt: a.excerpt,
      models: a.modelSlugs.map((slug) => models.get(slug)).filter((m): m is RecommendationModel => Boolean(m)).map(modelRefOf),
    };
  });
}

/** 인사이트 카드 숫자(28편·5편)의 근거 목록을 연다. */
export function openAnswersFor(snapshot: Snapshot, kind: 'wide' | 'grade'): void {
  const stats = snapshot.stats;
  const answers = stats?.shoeAnswers ?? 0;
  const questions = stats?.shoeQuestionCount ?? 6;
  const items = answerItemsOf(snapshot, { kind });
  if (kind === 'wide') {
    openEvidenceDrawer(snapshot, {
      title: `발볼·넓은 사이즈를 말한 답 ${items.length}편`,
      subtitle: `러닝화 질문 ${questions}개에 달린 답변 ${answers}편 가운데 '발볼'이나 '넓은 사이즈'를 언급한 답만 모았어요. 대부분은 넓은 사이즈를 고르라는 일반 조언이에요.`,
      items,
    });
  } else {
    openEvidenceDrawer(snapshot, {
      title: `2E·4E 폭 표기까지 말한 답 ${items.length}편`,
      subtitle: `러닝화 답변 ${answers}편 가운데 '2E·4E' 같은 폭 표기까지 꺼낸 답만 모았어요. 나머지는 브랜드 단위 조언이었어요.`,
      items,
    });
  }
}

/** AI 성적표 한 줄(한 AI)의 답변 6편을 연다. */
export function openAnswersForAi(
  snapshot: Snapshot,
  aiId: string,
  summary?: { recommended: number; wideConfirmed: number; widePct: number },
): void {
  const items = answerItemsOf(snapshot, { kind: 'ai', aiId });
  const aiName = items[0]?.aiName ?? aiId;
  const summaryText = summary
    ? `추천 모델 ${summary.recommended}개 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 모델 ${summary.wideConfirmed}개 · ${summary.widePct}%. `
    : '';
  openEvidenceDrawer(snapshot, {
    title: `${aiName} 러닝화 답변 ${items.length}편`,
    subtitle: `${summaryText}아래는 이 AI가 러닝화 질문에 답한 원문 발췌와 언급 모델이에요.`,
    items,
  });
}

function badge(text: string, tone: 'wide' | 'grade' | 'none'): HTMLElement {
  return el('span', { class: `evidence-badge evidence-badge-${tone}` }, [text]);
}

function buildAnswerItem(item: EvidenceAnswerItem): HTMLElement {
  const badges: HTMLElement[] = [];
  if (item.wideMention) badges.push(badge('발볼 언급', 'wide'));
  if (item.gradeMention) badges.push(badge('2E·4E 폭 표기', 'grade'));
  if (badges.length === 0) badges.push(badge('발볼 언급 없음', 'none'));

  const head = el('p', { class: 'evidence-head' }, [
    el('b', { class: 'evidence-ai' }, [item.aiName]),
    ...(item.provider ? [el('span', { class: 'evidence-provider' }, [item.provider])] : []),
    ...badges,
  ]);

  const questionParts: Node[] = [el('span', { class: 'evidence-q-text' }, [`“${item.questionText}”`])];
  if (item.questionUrl) {
    questionParts.push(
      el('a', { class: 'evidence-link', href: item.questionUrl, target: '_blank', rel: 'noopener noreferrer' }, [
        'GenRank.com 질문 페이지 ↗',
      ]),
    );
  }
  questionParts.push(
    el('a', { class: 'evidence-link evidence-link-app', href: item.appQuestionPath }, ['이 질문 전용 주소']),
  );
  const q = el('p', { class: 'evidence-q' }, questionParts);

  const excerpt = el('p', { class: 'evidence-excerpt' }, [item.excerpt]);

  const body: HTMLElement[] = [head, q, excerpt];

  if (item.models.length > 0) {
    const wideCount = item.models.filter((m) => m.wide).length;
    const label = el('p', { class: 'evidence-models-label' }, [
      `언급 모델 ${item.models.length}개`,
      el('span', { class: 'evidence-models-wide' }, [` · 발볼 넓은 사이즈 확인 ${wideCount}개`]),
    ]);
    const list = el(
      'ul',
      { class: 'evidence-models' },
      item.models.map((m) => {
        const tierText = m.wide && m.options.length > 0 ? `${m.options.join('·')} · ${m.tierLabel}` : m.tierLabel;
        return el('li', { class: 'evidence-model', 'data-wide-confirmed': m.wide ? 'true' : 'false' }, [
          el('span', { class: 'evidence-model-main' }, [
            el('a', { class: 'evidence-model-link', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, [
              `${m.name} ↗`,
            ]),
            el('span', { class: 'evidence-model-tier', 'data-wide-confirmed': m.wide ? 'true' : 'false' }, [tierText]),
          ]),
          el('a', { class: 'evidence-model-app', href: m.appPath }, ['앱에서 보기']),
        ]);
      }),
    );
    body.push(label, list);
  }

  return el('li', { class: 'evidence-item' }, body);
}

const DRAWER_ID = 'evidence-drawer';

function drawerElement(): HTMLDialogElement {
  const existing = document.getElementById(DRAWER_ID);
  if (existing instanceof HTMLDialogElement) return existing;
  if (existing) existing.remove();

  const dialog = document.createElement('dialog');
  dialog.id = DRAWER_ID;
  dialog.className = 'evidence-drawer';
  dialog.setAttribute('aria-labelledby', `${DRAWER_ID}-title`);

  const sheet = el('div', { class: 'evidence-sheet' }, [
    el('header', { class: 'evidence-header' }, [
      el('div', { class: 'evidence-header-text' }, [
        el('p', { class: 'micro' }, ['답변 근거 보기']),
        el('h2', { class: 'evidence-title', id: `${DRAWER_ID}-title` }, []),
        el('p', { class: 'evidence-subtitle' }, []),
      ]),
      el('button', { type: 'button', class: 'btn btn-small evidence-close', 'data-act': 'evidence-close' }, ['닫기']),
    ]),
    el('ol', { class: 'evidence-list' }, []),
    el('p', { class: 'evidence-foot' }, []),
  ]);
  dialog.append(sheet);

  dialog.addEventListener('click', (ev) => {
    if (ev.target === dialog) closeEvidenceDrawer();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('evidence-open');
  });
  dialog.querySelector('[data-act="evidence-close"]')?.addEventListener('click', () => closeEvidenceDrawer());

  document.body.append(dialog);
  return dialog;
}

export function closeEvidenceDrawer(): void {
  const dialog = document.getElementById(DRAWER_ID);
  if (dialog instanceof HTMLDialogElement) {
    if (dialog.open) dialog.close();
  } else if (dialog) {
    dialog.removeAttribute('open');
  }
  document.documentElement.classList.remove('evidence-open');
}

/** 근거 드로어를 열고 내용을 채운다. */
export function openEvidenceDrawer(snapshot: Snapshot, spec: EvidenceDrawerSpec): void {
  const dialog = drawerElement();
  const titleEl = dialog.querySelector('.evidence-title');
  const subEl = dialog.querySelector('.evidence-subtitle');
  const listEl = dialog.querySelector('.evidence-list');
  const footEl = dialog.querySelector('.evidence-foot');
  if (!titleEl || !subEl || !listEl || !footEl) return;

  titleEl.textContent = spec.title;
  subEl.textContent = spec.subtitle;
  if (spec.items.length > 0) {
    listEl.replaceChildren(...spec.items.map(buildAnswerItem));
  } else {
    listEl.replaceChildren(el('li', { class: 'evidence-empty' }, [spec.emptyText ?? '보여 줄 답변이 없어요.']));
  }
  const footParts: Node[] = [];
  const weekBadge = `${snapshot.meta.edition} (${snapshot.meta.weekStart} 기준)`;
  footParts.push(
    document.createTextNode(
      spec.footNote ?? `출처: GenRank.com · ${weekBadge} 측정 · 답변 원문에서 뽑은 발췌이고 줄인 부분은 말줄임표로 표시했어요.`,
    ),
  );
  footEl.replaceChildren(...footParts);

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  document.documentElement.classList.add('evidence-open');
}
