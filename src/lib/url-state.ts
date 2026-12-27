/**
 * 모델·질문마다 따로 열리는 주소.
 * - 정적 주소: `/widefit/model/<entitySlug>/`, `/widefit/question/<slug>/`
 *   (빌드할 때 실제 HTML을 만들어 두므로 새로고침·직접 접근·검색 크롤링이 그대로 동작한다)
 * - 기존 query 주소: `?model=<entitySlug>`, `?question=<slug>` — 호환용으로 계속 읽는다.
 *
 * 사이트 루트(`/widefit/`)는 GitHub Pages 프로젝트 주소 기준이다. 자산 경로(vite base)와
 * snapshot-meta.json 조회도 같은 루트를 쓴다.
 */

export const SITE_BASE_PATH = '/widefit/';

export interface RouteState {
  modelSlug: string | null;
  questionSlug: string | null;
}

function cleanSlug(v: string | null | undefined): string | null {
  if (!v) return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

const MODEL_PATH_RE = /\/model\/([^/]+)\/?$/;
const QUESTION_PATH_RE = /\/question\/([^/]+)\/?$/;

/**
 * `location.pathname`과 `location.search`를 함께 해석한다.
 * 정적 경로(/model/<slug>/, /question/<slug>/)를 먼저 보고, 없으면 예전 query(?model=·?question=)를 읽는다.
 */
export function parseRoute(search: string, pathname: string = ''): RouteState {
  const path = pathname || '';
  const modelMatch = MODEL_PATH_RE.exec(path);
  if (modelMatch && modelMatch[1]) {
    const slug = cleanSlug(decodeSegment(modelMatch[1]));
    if (slug) return { modelSlug: slug, questionSlug: null };
  }
  const questionMatch = QUESTION_PATH_RE.exec(path);
  if (questionMatch && questionMatch[1]) {
    const slug = cleanSlug(decodeSegment(questionMatch[1]));
    if (slug) return { modelSlug: null, questionSlug: slug };
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    modelSlug: cleanSlug(params.get('model')),
    questionSlug: cleanSlug(params.get('question')),
  };
}

/** 모델 한 개 정적 페이지 경로(사이트 루트 기준). */
export function modelPagePath(entitySlug: string): string {
  return `${SITE_BASE_PATH}model/${encodeURIComponent(entitySlug)}/`;
}

/** 질문 한 개 정적 페이지 경로(사이트 루트 기준). */
export function questionPagePath(slug: string): string {
  return `${SITE_BASE_PATH}question/${encodeURIComponent(slug)}/`;
}

/** 첫 화면 경로. */
export function homePath(): string {
  return SITE_BASE_PATH;
}

/** 사이트 기준 주소에 모델 정적 페이지 주소를 만든다(검색·공유용 절대 주소). */
export function modelPageUrl(baseUrl: string, entitySlug: string): string {
  return new URL(modelPagePath(entitySlug), baseUrl).toString();
}

export function questionPageUrl(baseUrl: string, slug: string): string {
  return new URL(questionPagePath(slug), baseUrl).toString();
}

/** 같은 사이트 안에서 쓰는 href — `<a href="/widefit/model/.../">`용. */
export function modelHref(entitySlug: string): string {
  return modelPagePath(entitySlug);
}

export function questionHref(slug: string): string {
  return questionPagePath(slug);
}

/** 현재 주소에서 모델·질문 경로만 바꿔 history에 남긴다(새로고침·공유해도 같은 화면). */
export function replaceRoute(
  currentHref: string,
  next: Partial<RouteState>,
  opts: { hash?: string | null } = {},
): string {
  const url = new URL(currentHref);
  const current = parseRoute(url.search, url.pathname);
  const model = next.modelSlug !== undefined ? next.modelSlug : current.modelSlug;
  const question = next.questionSlug !== undefined ? next.questionSlug : current.questionSlug;
  const nextUrl = new URL(model ? modelPagePath(model) : question ? questionPagePath(question) : homePath(), url.origin);
  if (opts.hash !== undefined) nextUrl.hash = opts.hash ?? '';
  else nextUrl.hash = url.hash;
  return nextUrl.toString();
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
