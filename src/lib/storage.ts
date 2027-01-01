/**
 * 다시 찾아올 이유 — 이 기기(localStorage)에만 남기는 기록.
 *
 * - 사진은 저장하지 않는다(브라우저 메모리에서만 처리).
 * - 저장하는 것: 최근 측정 숫자(길이·발볼·등급·측정 주), 찜한 모델 id, 저장한 매장 카드 문구,
 *   그리고 지난 방문 때 본 추천 모델 목록(새 주 측정이 나오면 바뀐 모델을 알려 주려고).
 * - JSON 하나(`hanchisu.v1`)로 두고, 형식이 깨졌으면 빈 기록으로 시작한다.
 */

import { classifyEdition, type EditionRelation } from './edition';
import { roundMeasuredMm, type Sex } from './grade';

export const STORE_KEY = 'hanchisu.v1';
export const MAX_MEASUREMENTS = 5;
export const MAX_CARDS = 6;

export type MeasurementSource = 'photo' | 'demo' | 'manual' | 'shared';

export interface StoredMeasurement {
  id: string;
  /** ISO 시각 */
  at: string;
  lengthMm: number;
  widthMm: number;
  sex: Sex;
  /** 예: '2E · 넓음' */
  gradeLabel: string;
  gradeCode: string;
  source: MeasurementSource;
  weekLabel: string;
  edition: string;
}

export interface StoredCard {
  id: string;
  at: string;
  modelId: string | null;
  modelName: string | null;
  modelSlug: string | null;
  /** 대표 문구 한 줄(예: "ASICS Novablast 6, 2E 270mm 있나요?") */
  say: string;
  /** 복사 버튼과 같은 전체 카드 문구 */
  text: string;
  weekLabel: string;
  edition: string;
}

/** 지난 방문 때 본 스냅샷 요약 — 새 주 측정이 나오면 추천 모델 변화를 비교한다. */
export interface SeenSnapshot {
  edition: string;
  weekLabel: string;
  weekStart: string;
  modelIds: string[];
  wideYesIds: string[];
  at: string;
}

// 사진이나 실측치 대신 사용자가 선택한 판매 규격만 보관한다.
export function validFitFilter(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const match = /^(2E|4E)-(\d{3})(-official)?$/.exec(v);
  if (!match) return false;
  const mm = Number(match[2]);
  return mm >= 210 && mm <= 350 && mm % 5 === 0;
}

export interface StoreData {
  watchFit?: string;
  version: 1;
  measurements: StoredMeasurement[];
  favorites: string[];
  cards: StoredCard[];
  seen: SeenSnapshot | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function emptyStore(): StoreData {
  return { version: 1, measurements: [], favorites: [], cards: [], seen: null };
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function isMeasurement(v: unknown): v is StoredMeasurement {
  if (!v || typeof v !== 'object') return false;
  const m = v as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    typeof m.at === 'string' &&
    typeof m.lengthMm === 'number' &&
    typeof m.widthMm === 'number' &&
    (m.sex === 'men' || m.sex === 'women') &&
    typeof m.gradeLabel === 'string' &&
    typeof m.gradeCode === 'string'
  );
}

function isCard(v: unknown): v is StoredCard {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  return typeof c.id === 'string' && typeof c.at === 'string' && typeof c.text === 'string';
}

function isSeen(v: unknown): v is SeenSnapshot {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.edition === 'string' && Array.isArray(s.modelIds) && Array.isArray(s.wideYesIds);
}

/** localStorage에 저장된 기록을 읽는다. 없거나 깨졌으면 빈 기록. */
export function readStore(storage: StorageLike | null | undefined): StoreData {
  return readLatestStore(storage) ?? emptyStore();
}

/** 쓰기 직전 읽기 실패와 정말로 빈 저장소를 구별한다. */
export function readLatestStore(storage: StorageLike | null | undefined): StoreData | null {
  if (!storage) return null;
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORE_KEY);
  } catch {
    return null;
  }
  if (raw == null) return emptyStore();
  try {
    const parsed = JSON.parse(raw) as Partial<StoreData> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const measurements = Array.isArray(parsed.measurements) ? parsed.measurements.filter(isMeasurement) : [];
    const cards = Array.isArray(parsed.cards) ? parsed.cards.filter(isCard) : [];
    const favorites = asStringArray(parsed.favorites);
    const seen = isSeen(parsed.seen)
      ? {
          edition: parsed.seen.edition,
          weekLabel: String(parsed.seen.weekLabel ?? ''),
          weekStart: String(parsed.seen.weekStart ?? ''),
          modelIds: asStringArray(parsed.seen.modelIds),
          wideYesIds: asStringArray(parsed.seen.wideYesIds),
          at: String(parsed.seen.at ?? ''),
        }
      : null;
    return {
      version: 1,
      ...(validFitFilter(parsed.watchFit) ? { watchFit: parsed.watchFit } : {}),
      measurements: measurements.slice(0, MAX_MEASUREMENTS),
      favorites: [...new Set(favorites)],
      cards: cards.slice(0, MAX_CARDS),
      seen,
    };
  } catch {
    return null;
  }
}

// 다른 탭이 직전에 쓴 기록도 반영한다. 성공해야만 화면에 적용할 새 값을 반환한다.
export function changeStore(storage: StorageLike | null | undefined, change: (latest: StoreData) => StoreData): StoreData | null {
  const latest = readLatestStore(storage);
  if (!latest) return null;
  const next = change(latest);
  return next === latest || writeStore(next, storage) ? next : null;
}

/** 기록을 저장한다. 저장 공간이 막혀 있으면 false. */
export function writeStore(data: StoreData, storage: StorageLike | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearStore(storage: StorageLike | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(STORE_KEY);
  } catch {
    /* 무시 */
  }
}

export interface MeasurementInput {
  lengthMm: number;
  widthMm: number;
  sex: Sex;
  gradeLabel: string;
  gradeCode: string;
  source: MeasurementSource;
  weekLabel: string;
  edition: string;
}

export interface AddMeasurementOptions {
  now?: Date;
  id?: string;
}

/**
 * 측정 기록을 맨 앞에 넣는다. 직전 기록과 숫자·성별이 같으면 새로 쌓지 않고 시각만 새로 찍는다
 * (같은 측정을 두 번 저장해 목록이 지저분해지지 않게).
 * 이전 기록(비교 기준)은 `previous`로 돌려준다.
 */
export function addMeasurement(
  data: StoreData,
  input: MeasurementInput,
  opts: AddMeasurementOptions = {},
): { data: StoreData; record: StoredMeasurement; previous: StoredMeasurement | null } {
  const now = opts.now ?? new Date();
  const at = now.toISOString();
  // 등급 분류·화면 표시와 같은 소수 첫째 자리 정밀도로 저장한다(101.2mm가 101mm로 깎여 등급이 뒤집히지 않게).
  const lengthMm = roundMeasuredMm(input.lengthMm);
  const widthMm = roundMeasuredMm(input.widthMm);
  const last = data.measurements[0] ?? null;
  if (last && last.lengthMm === lengthMm && last.widthMm === widthMm && last.sex === input.sex) {
    const record: StoredMeasurement = {
      ...last,
      at,
      gradeLabel: input.gradeLabel,
      gradeCode: input.gradeCode,
      source: input.source,
      weekLabel: input.weekLabel,
      edition: input.edition,
    };
    return {
      data: { ...data, measurements: [record, ...data.measurements.slice(1)] },
      record,
      previous: data.measurements[1] ?? null,
    };
  }
  const record: StoredMeasurement = {
    id: opts.id ?? `m-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    at,
    lengthMm,
    widthMm,
    sex: input.sex,
    gradeLabel: input.gradeLabel,
    gradeCode: input.gradeCode,
    source: input.source,
    weekLabel: input.weekLabel,
    edition: input.edition,
  };
  return {
    data: { ...data, measurements: [record, ...data.measurements].slice(0, MAX_MEASUREMENTS) },
    record,
    previous: last,
  };
}

/** 찜한 모델을 켜고 끈다. */
export function toggleFavorite(data: StoreData, modelId: string): StoreData {
  const has = data.favorites.includes(modelId);
  return {
    ...data,
    favorites: has ? data.favorites.filter((id) => id !== modelId) : [...data.favorites, modelId],
  };
}

export interface CardInput {
  modelId: string | null;
  modelName: string | null;
  modelSlug: string | null;
  say: string;
  text: string;
  weekLabel: string;
  edition: string;
}

export interface AddCardOptions {
  now?: Date;
  id?: string;
}

/** 매장 말하기 카드를 저장한다. 같은 문구가 이미 있으면 새로 쌓지 않고 시각만 갱신한다. */
export function addCard(
  data: StoreData,
  input: CardInput,
  opts: AddCardOptions = {},
): { data: StoreData; card: StoredCard; isNew: boolean } {
  const now = opts.now ?? new Date();
  const at = now.toISOString();
  const existing = data.cards.find((c) => c.text === input.text);
  if (existing) {
    const card: StoredCard = { ...existing, at, weekLabel: input.weekLabel, edition: input.edition };
    return {
      data: { ...data, cards: [card, ...data.cards.filter((c) => c.id !== existing.id)] },
      card,
      isNew: false,
    };
  }
  const card: StoredCard = {
    id: opts.id ?? `c-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    at,
    modelId: input.modelId,
    modelName: input.modelName,
    modelSlug: input.modelSlug,
    say: input.say,
    text: input.text,
    weekLabel: input.weekLabel,
    edition: input.edition,
  };
  return { data: { ...data, cards: [card, ...data.cards].slice(0, MAX_CARDS) }, card, isNew: true };
}

export function removeCard(data: StoreData, id: string): StoreData {
  return { ...data, cards: data.cards.filter((c) => c.id !== id) };
}

export interface SeenDiff {
  hasPrevious: boolean;
  /** 지난 방문 기록과 지금 스냅샷의 측정 주 관계. 비교할 기록이 없으면 null */
  relation: EditionRelation | null;
  /** 지금 스냅샷이 지난 방문보다 정말 새 주일 때만 true */
  newWeek: boolean;
  previousWeekLabel: string;
  added: string[];
  removed: string[];
  wideAdded: string[];
  wideRemoved: string[];
}

/**
 * 지난 방문 때 본 추천 목록과 지금 목록을 비교한다.
 * edition이 다르다는 이유만으로 새 주라고 하지 않고 edition과 weekStart를 함께 본다.
 * older·conflict·invalid(형식 손상)이면 신규 주 알림도, 추가·삭제 목록도 만들지 않고 기존 최신 기록을 그대로 둔다.
 * legacy_missing(구버전 저장값 — edition은 유효하고 weekStart만 누락)이면 지금 스냅샷을 기준선으로 조용히 옮길 수
 * 있다는 신호만 relation으로 돌려주고(newWeek=false, added/removed 비움), 새 주 알림은 하지 않는다.
 */
export function diffSeen(prev: SeenSnapshot | null, current: SeenSnapshot): SeenDiff {
  if (!prev) {
    return {
      hasPrevious: false,
      relation: null,
      newWeek: false,
      previousWeekLabel: '',
      added: [],
      removed: [],
      wideAdded: [],
      wideRemoved: [],
    };
  }
  const relation = classifyEdition(prev, current);
  if (relation !== 'newer') {
    return {
      hasPrevious: true,
      relation,
      newWeek: false,
      previousWeekLabel: prev.weekLabel,
      added: [],
      removed: [],
      wideAdded: [],
      wideRemoved: [],
    };
  }
  const prevIds = new Set(prev.modelIds);
  const curIds = new Set(current.modelIds);
  const prevWide = new Set(prev.wideYesIds);
  const curWide = new Set(current.wideYesIds);
  return {
    hasPrevious: true,
    relation,
    newWeek: true,
    previousWeekLabel: prev.weekLabel,
    added: current.modelIds.filter((id) => !prevIds.has(id)),
    removed: prev.modelIds.filter((id) => !curIds.has(id)),
    wideAdded: current.wideYesIds.filter((id) => !prevWide.has(id)),
    wideRemoved: prev.wideYesIds.filter((id) => !curWide.has(id)),
  };
}

/**
 * 지금 스냅샷(current)으로 저장된 seen을 덮어써도 되는지.
 *  - 처음 방문이면 true
 *  - 지금 스냅샷이 저장된 기록보다 분명히 새 주(newer)면 true
 *  - 구버전 저장값(legacy_missing — edition은 유효하고 weekStart만 누락)이면 지금 스냅샷을 새 기준선으로 옮긴다(true).
 *    이때는 새 주 알림·추가/삭제 목록을 내지 않고 seen만 바꾸며 measurements·favorites·cards는 그대로 둔다.
 *  - older·conflict·invalid(형식 손상)이면 기존 seen을 보존한다(false).
 */
export function shouldReplaceSeen(prev: SeenSnapshot | null, current: SeenSnapshot): boolean {
  if (!prev) return true;
  const relation = classifyEdition(prev, current);
  return relation === 'newer' || relation === 'legacy_missing';
}

/** 받침에 맞는 조사 '으로'/'로' — '아주 넓음'처럼 받침이 있으면 '으로', '서울'·'2E'처럼 없거나 ㄹ 받침이면 '로'. */
export function withEuroRo(word: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (!(code >= 0xac00 && code <= 0xd7a3)) return `${word}로`;
  const jong = (code - 0xac00) % 28;
  return `${word}${jong !== 0 && jong !== 8 ? '으로' : '로'}`;
}

/** '지난 측정 대비' 한 줄 — 숫자 변화와 등급 변화. 비교할 이전 기록이 없으면 null. */
export function compareMeasurements(prev: StoredMeasurement | null, cur: StoredMeasurement): string | null {
  if (!prev) return null;
  const dLen = cur.lengthMm - prev.lengthMm;
  const dWid = cur.widthMm - prev.widthMm;
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
  const sameGrade = prev.gradeLabel === cur.gradeLabel && prev.sex === cur.sex;
  const gradeText = sameGrade ? `등급은 그대로(${cur.gradeLabel})` : `등급이 ${prev.gradeLabel} → ${withEuroRo(cur.gradeLabel)} 바뀌었어요`;
  if (dLen === 0 && dWid === 0) {
    return sameGrade
      ? `지난 측정과 같은 숫자예요(${cur.lengthMm}mm · ${cur.widthMm}mm · ${cur.gradeLabel}).`
      : `숫자는 같지만 ${gradeText}.`;
  }
  return `지난 측정보다 길이 ${signed(dLen)}mm · 발볼 ${signed(dWid)}mm · ${gradeText}.`;
}

/** 목록에 보여 줄 짧은 날짜 (KST 기준 '12월 27일 18:42'). */
export function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')}월 ${get('day')}일 ${get('hour')}:${get('minute')}`;
}
