/**
 * 내 발 측정 결과 공유 링크 — 숫자(발 길이·발볼 mm)와 성별, 고른 모델 slug만 주소에 담는다.
 * 사진·이름 같은 개인정보는 넣지 않는다. 주소를 다시 열면 같은 측정값·등급·추천·매장 카드가 복원된다.
 *
 * 주소 예: `https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m&model=나이키-페가수스42`
 *  - len     : 발 길이(mm, 소수 첫째 자리까지, 180~330)
 *  - width   : 발볼(mm, 소수 첫째 자리까지, 65~140 · 발 길이보다 짧아야 함)
 *  - gender  : m(남성) · w(여성)
 *  - model   : 고른 모델의 entitySlug (없으면 생략)
 *
 * 정밀도: 화면은 mm를 정수로 반올림해 보여 주지만 등급은 실제 측정값(소수 포함)으로 판정한다.
 * 그래서 공유 링크도 소수 첫째 자리까지 보존한다 — `235/101.2mm`(넓음)를 `101mm`로 반올림해 저장하면
 * 다시 열었을 때 `보통`으로 등급이 바뀐다(2026-12-28 Dots 지적).
 *
 * 공유 조회 전용 모드: 남의 공유 링크를 열었을 때 받은 측정값을 수신자의 개인 이력(localStorage)에
 * 자동 저장하지 않는다. 화면에 `이 결과 내 기록에 저장` 버튼을 두고, 그 버튼을 눌렀을 때만 저장한다.
 */

import { formatMeasuredMm, roundMeasuredMm, type Sex } from './grade';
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

/** mm 한 자리 소수까지 — 정수 1~3자리, 또는 소수 첫째 자리 1자리. */
const MM_ONE_DECIMAL = /^\d{1,3}(\.\d)?$/;
/** 모델 slug에 쓰는 글자 — 한글·영문·숫자·하이픈·밑줄·점만(공백·괄호·태그 문자 금지). */
const SAFE_MODEL_SLUG = /^[0-9A-Za-z가-힣._-]+$/;

/** 공유 링크로 복원한 화면의 안내 — 사진 추정인지 줄자 값인지 공유 링크만으로 단정하지 않는다. */
export const SHARED_MEASURE_NOTE = '공유된 측정값으로 계산했어요.';
/** 공유 링크에서 저장한 측정값(source: 'shared')을 다시 열었을 때의 안내 */
export const SHARED_SAVED_MEASURE_NOTE = '공유로 저장한 측정값으로 계산했어요.';
/** 줄자 직접 입력값을 계산했을 때의 안내 */
export const MANUAL_MEASURE_NOTE = '줄자로 직접 잰 값을 그대로 계산했어요.';
/** 사진·데모로 잰 값을 저장해 두었다가 다시 계산할 때의 안내 */
export const SAVED_PHOTO_MEASURE_NOTE = '저장해 둔 측정값으로 계산했어요.';
/** 공유 결과를 내 개인 이력에 저장하는 버튼 이름 */
export const SHARED_SAVE_LABEL = '이 결과 내 기록에 저장';
/** 공유 조회 전용 모드 이름 — measure-view의 Mode와 main의 자동 저장 판정이 함께 쓴다. */
export const SHARED_READONLY_MODE = 'shared';

/** 이 측정 모드가 공유 링크 조회 전용(자동 저장 금지)인가. */
export function isReadOnlyShareMode(mode: string): boolean {
  return mode === SHARED_READONLY_MODE;
}

/**
 * 이 측정 모드의 결과를 개인 이력에 자동 저장해도 되는가.
 * 공유 링크로 연 `shared` 모드는 자동 저장하지 않고, `이 결과 내 기록에 저장` 버튼을 눌렀을 때만
 * manual 모드로 바뀌어 저장된다.
 */
export function shouldAutoSaveMeasurement(mode: string): boolean {
  return mode === 'photo' || mode === 'demo' || mode === 'manual';
}

/** 저장한 측정값의 출처에 맞는 안내 한 줄 — 공유 저장은 '줄자로 직접 잰 값'으로 단정하지 않는다. */
export function savedMeasureNote(source: string | null | undefined): string {
  if (source === 'shared') return SHARED_SAVED_MEASURE_NOTE;
  if (source === 'photo' || source === 'demo') return SAVED_PHOTO_MEASURE_NOTE;
  return MANUAL_MEASURE_NOTE;
}

/** 공유 링크에 넣는 mm 값 — 등급 분류와 같은 소수 첫째 자리 정밀도로 맞춘다. */
export function roundShareMm(value: number): number {
  return roundMeasuredMm(value);
}

/** mm를 query 값 문자열로 — 정수면 소수점 없이, 소수면 첫째 자리까지(예: 107, 101.2). */
export function formatShareMm(value: number): string {
  return formatMeasuredMm(value);
}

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
  const length = roundShareMm(state.lengthMm);
  const width = roundShareMm(state.widthMm);
  if (!isPlausibleMeasurement(length, width)) return null;
  const params = new URLSearchParams();
  params.set('len', formatShareMm(length));
  params.set('width', formatShareMm(width));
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
 * mm는 소수 첫째 자리까지 허용하고(예: `101.2`), 하나라도 빠지거나 범위 밖(길이 150·발볼 0·
 * 발볼 ≥ 길이·소수 둘째 자리 이상·알 수 없는 gender 등)이면 null — 잘못된 링크로 엉뚱한 등급을 보여 주지 않는다.
 */
export function parseShareParams(search: string): ParsedShareResult | null {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const lenRaw = params.get('len');
  const widthRaw = params.get('width');
  if (lenRaw === null || widthRaw === null) return null;
  const lenText = lenRaw.trim();
  const widthText = widthRaw.trim();
  if (!MM_ONE_DECIMAL.test(lenText) || !MM_ONE_DECIMAL.test(widthText)) return null;
  const lengthMm = Number(lenText);
  const widthMm = Number(widthText);
  if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm)) return null;
  if (!isPlausibleMeasurement(lengthMm, widthMm)) return null;
  const gender = (params.get('gender') ?? '').trim().toLowerCase();
  const sex: Sex | null = gender === 'm' || gender === 'men' ? 'men' : gender === 'w' || gender === 'women' ? 'women' : null;
  if (!sex) return null;
  const modelSlug = cleanShareModelSlug(params.get('model'));
  return { lengthMm, widthMm, sex, modelSlug };
}
