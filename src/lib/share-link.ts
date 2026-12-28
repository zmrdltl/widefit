/**
 * 내 발 측정 결과 공유 링크 — 숫자(발 길이·발볼 mm)와 성별, 고른 모델 slug만 주소에 담는다.
 * 사진·이름 같은 개인정보는 넣지 않는다. 주소를 다시 열면 같은 측정값·등급·추천·매장 카드가 복원된다.
 *
 * 주소 예: `https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m&model=나이키-페가수스42`
 *  - len     : 발 길이(mm, 정수, 180~330)
 *  - width   : 발볼(mm, 정수, 65~140 · 발 길이보다 짧아야 함)
 *  - gender  : m(남성) · w(여성)
 *  - model   : 고른 모델의 entitySlug (없으면 생략)
 */

import type { Sex } from './grade';
import { isPlausibleMeasurement } from './measure';
import { homePath } from './url-state';

export interface ShareResultState {
  lengthMm: number;
  widthMm: number;
  sex: Sex;
  modelSlug?: string | null;
}

export interface ParsedShareResult {
  lengthMm: number;
  widthMm: number;
  sex: Sex;
  modelSlug: string | null;
}

const DIGITS_ONLY = /^\d{1,3}$/;
/** 모델 slug에 쓰는 글자 — 한글·영문·숫자·하이픈·밑줄·점만(공백·괄호·태그 문자 금지). */
const SAFE_MODEL_SLUG = /^[0-9A-Za-z가-힣._-]+$/;

/** 모델 slug — 안전한 글자로 된 1~200자만 받는다. lookup 키로만 쓰고 화면에 그대로 넣지 않는다. */
export function cleanShareModelSlug(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 200) return null;
  if (!SAFE_MODEL_SLUG.test(trimmed)) return null;
  return trimmed;
}

/** 측정값을 공유 query 문자열로 만든다. 안전한 값이 아니면 null. */
export function buildShareQuery(state: ShareResultState): string | null {
  const length = Math.round(state.lengthMm);
  const width = Math.round(state.widthMm);
  if (!isPlausibleMeasurement(length, width)) return null;
  const params = new URLSearchParams();
  params.set('len', String(length));
  params.set('width', String(width));
  params.set('gender', state.sex === 'women' ? 'w' : 'm');
  const slug = cleanShareModelSlug(state.modelSlug);
  if (slug) params.set('model', slug);
  return params.toString();
}

/** 사이트 첫 화면 주소에 공유 query를 붙인 절대 주소를 만든다. 값이 안전하지 않으면 null. */
export function buildShareUrl(baseHref: string, state: ShareResultState): string | null {
  const query = buildShareQuery(state);
  if (!query) return null;
  try {
    const origin = new URL(baseHref).origin;
    return `${origin}${homePath()}?${query}`;
  } catch {
    return null;
  }
}

/**
 * 주소의 `len`·`width`·`gender`·`model`을 읽는다.
 * 하나라도 빠지거나 범위 밖(길이 150·발볼 0·발볼 ≥ 길이·알 수 없는 gender 등)이면 null —
 * 잘못된 링크로 엉뚱한 등급을 보여 주지 않는다.
 */
export function parseShareParams(search: string): ParsedShareResult | null {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const lenRaw = params.get('len');
  const widthRaw = params.get('width');
  if (lenRaw === null || widthRaw === null) return null;
  const lenText = lenRaw.trim();
  const widthText = widthRaw.trim();
  if (!DIGITS_ONLY.test(lenText) || !DIGITS_ONLY.test(widthText)) return null;
  const lengthMm = Number(lenText);
  const widthMm = Number(widthText);
  if (!isPlausibleMeasurement(lengthMm, widthMm)) return null;
  const gender = (params.get('gender') ?? '').trim().toLowerCase();
  const sex: Sex | null = gender === 'm' || gender === 'men' ? 'men' : gender === 'w' || gender === 'women' ? 'women' : null;
  if (!sex) return null;
  const modelSlug = cleanShareModelSlug(params.get('model'));
  return { lengthMm, widthMm, sex, modelSlug };
}
