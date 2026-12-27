/**
 * 모델·질문마다 따로 열리는 주소.
 * - `?model=<entitySlug>` → 그 모델 한 개의 페이지(교차표에서 그 모델을 맨 위에 자세히 보여 준다)
 * - `?question=<slug>` → 그 질문에 대한 페이지(질문 요약 + 그 질문 답변에 나온 모델만)
 * 해시(#/model/...) 대신 쿼리를 써서 검색엔진과 공유 미리보기가 그대로 읽게 한다.
 */

export interface RouteState {
  modelSlug: string | null;
  questionSlug: string | null;
}

function cleanSlug(v: string | null): string | null {
  if (!v) return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** `location.search` 문자열을 해석한다. */
export function parseRoute(search: string): RouteState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    modelSlug: cleanSlug(params.get('model')),
    questionSlug: cleanSlug(params.get('question')),
  };
}

/** 사이트 기준 주소(예: `https://zmrdltl.github.io/widefit/`)에 모델 페이지 주소를 만든다. */
export function modelPageUrl(baseUrl: string, entitySlug: string): string {
  return `${baseUrl}?model=${encodeURIComponent(entitySlug)}`;
}

export function questionPageUrl(baseUrl: string, slug: string): string {
  return `${baseUrl}?question=${encodeURIComponent(slug)}`;
}

/** 같은 사이트 안에서 쓰는 상대 주소 — `<a href="?model=...">`용. */
export function modelHref(entitySlug: string): string {
  return `?model=${encodeURIComponent(entitySlug)}`;
}

export function questionHref(slug: string): string {
  return `?question=${encodeURIComponent(slug)}`;
}

/** 현재 주소에서 `model`·`question`만 바꿔 history에 남긴다(새로고침·공유해도 같은 화면). */
export function replaceRoute(
  currentHref: string,
  next: Partial<RouteState>,
  opts: { hash?: string | null } = {},
): string {
  const url = new URL(currentHref);
  const model = next.modelSlug !== undefined ? next.modelSlug : url.searchParams.get('model');
  const question = next.questionSlug !== undefined ? next.questionSlug : url.searchParams.get('question');
  url.searchParams.delete('model');
  url.searchParams.delete('question');
  if (model) url.searchParams.set('model', model);
  if (question) url.searchParams.set('question', question);
  if (opts.hash !== undefined) url.hash = opts.hash ?? '';
  return url.toString();
}

/** 모델·질문 페이지의 제목·설명 — 검색 결과와 공유 미리보기에 쓰인다. */
export function routeTitle(route: RouteState, modelName: string | null, questionText: string | null): string | null {
  if (route.modelSlug && modelName) {
    return `${modelName} — 발볼 넓은 사이즈 확인 · 한치수`;
  }
  if (route.questionSlug && questionText) {
    return `${questionText} — AI 답변 살펴보기 · 한치수`;
  }
  return null;
}
