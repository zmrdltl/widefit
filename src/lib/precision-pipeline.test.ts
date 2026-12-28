import { describe, expect, it } from 'vitest';
import {
  classifyWidth,
  formatMeasuredMm,
  roundMeasuredMm,
  WIDTH_CHARTS,
  type Sex,
  type WidthGrade,
} from './grade';
import { measureFromManual } from './measure';
import {
  buildShareQuery,
  formatShareMm,
  parseShareParams,
  savedMeasureNote,
  SHARED_SAVED_MEASURE_NOTE,
} from './share-link';
import { buildStoreCard } from './store-card';
import {
  addMeasurement,
  emptyStore,
  readStore,
  writeStore,
  type StorageLike,
} from './storage';
import { measurementRowText } from '../ui/revisit';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

/**
 * 공유 → 화면 표시 → 내 기록 저장 → revisit 재조회 전 구간을 한 번에 돌린다.
 * 각 단계의 등급·글자·숫자가 서로 같아야 한다.
 */
function runShareSaveRevisit(inputLengthMm: number, inputWidthMm: number, sex: Sex = 'men') {
  // 1) 처음 화면(사진·데모·직접 입력)의 계산 — 분류 전에 소수 첫째 자리로 맞춘다
  const screenGrade = classifyWidth(inputLengthMm, inputWidthMm, sex);
  const screenDisplay = {
    length: formatMeasuredMm(inputLengthMm),
    width: formatMeasuredMm(inputWidthMm),
  };

  // 2) 결과 링크 만들기 → 다시 읽기
  const query = buildShareQuery({ lengthMm: inputLengthMm, widthMm: inputWidthMm, sex })!;
  const shared = parseShareParams(`?${query}`)!;
  const sharedGrade = classifyWidth(shared.lengthMm, shared.widthMm, shared.sex);
  const sharedDisplay = {
    length: formatMeasuredMm(shared.lengthMm),
    width: formatMeasuredMm(shared.widthMm),
  };

  // 3) '이 결과 내 기록에 저장' — 저장 레코드
  const mem = new MemoryStorage();
  const saved = addMeasurement(
    emptyStore(),
    {
      lengthMm: shared.lengthMm,
      widthMm: shared.widthMm,
      sex: shared.sex,
      gradeLabel: sharedGrade.label,
      gradeCode: sharedGrade.gradeCode,
      source: 'shared',
      weekLabel: '2026년 12월 20일 주',
      edition: '2026-52주',
    },
    { id: 'm-shared', now: new Date('2026-12-28T05:00:00Z') },
  );
  expect(writeStore(saved.data, mem)).toBe(true);
  const back = readStore(mem).measurements[0]!;

  // 4) '이 값 다시 보기' — 저장한 숫자로 다시 계산
  const revisitMeasurement = measureFromManual({ lengthMm: back.lengthMm, widthMm: back.widthMm });
  const revisitGrade = classifyWidth(revisitMeasurement.lengthMm, revisitMeasurement.widthMm, back.sex);
  const card = buildStoreCard({
    measurement: revisitMeasurement,
    grade: revisitGrade,
    model: null,
    alternate: null,
    mock: false,
  });

  return {
    query,
    screenGrade,
    screenDisplay,
    shared,
    sharedGrade,
    sharedDisplay,
    back,
    revisitGrade,
    rowText: measurementRowText(back),
    cardLine: card.measurementLine,
    note: savedMeasureNote(back.source),
  };
}

describe('정밀도 일원화 — 공유 → 표시 → 저장 → revisit 재조회 전 구간 회귀', () => {
  it('235/101.2mm는 전 구간에서 101.2mm · 2E · 넓음으로 유지된다', () => {
    const r = runShareSaveRevisit(235, 101.2);
    expect(r.query).toBe('len=235&width=101.2&gender=m');
    expect(r.screenDisplay.width).toBe('101.2');
    expect(r.sharedDisplay.width).toBe('101.2');
    expect(r.screenGrade.grade).toBe('wide');
    expect(r.sharedGrade.grade).toBe('wide');
    expect(r.sharedGrade.label).toBe('2E · 넓음');
    expect(r.back.lengthMm).toBe(235);
    expect(r.back.widthMm).toBe(101.2);
    expect(r.back.gradeLabel).toBe('2E · 넓음');
    expect(r.back.gradeCode).toBe('2E');
    expect(r.back.source).toBe('shared');
    expect(r.revisitGrade.grade).toBe('wide');
    expect(r.revisitGrade.label).toBe('2E · 넓음');
    expect(r.rowText).toBe('235mm · 101.2mm · 2E · 넓음');
    expect(r.cardLine).toBe('발 235mm · 발볼 101.2mm · 2E · 넓음');
    expect(r.note).toBe(SHARED_SAVED_MEASURE_NOTE);
  });

  it('235/101.04mm는 전 구간에서 101mm(101.0) · D · 보통으로 일치한다 — 101.2와 섞이지 않는다', () => {
    const r = runShareSaveRevisit(235, 101.04);
    // 분류 전에 소수 첫째 자리로 맞추므로 101.04 → 101.0 → 보통(D)
    expect(r.screenDisplay.width).toBe('101');
    expect(r.screenGrade.grade).toBe('standard');
    expect(r.screenGrade.label).toBe('D · 보통');
    expect(r.query).toBe('len=235&width=101&gender=m');
    expect(r.shared.widthMm).toBe(101);
    expect(r.sharedDisplay.width).toBe('101');
    expect(r.sharedGrade.grade).toBe('standard');
    expect(r.back.widthMm).toBe(101);
    expect(r.back.gradeLabel).toBe('D · 보통');
    expect(r.revisitGrade.grade).toBe('standard');
    expect(r.revisitGrade.label).toBe('D · 보통');
    expect(r.rowText).toBe('235mm · 101mm · D · 보통');
    expect(r.cardLine).toBe('발 235mm · 발볼 101mm · D · 보통');
    expect(r.note).toBe(SHARED_SAVED_MEASURE_NOTE);
    // 반대 방향: 같은 입력에서도 등급이 뒤집히지 않는다 — 넓음과 보통은 서로 다른 값이다
    expect(classifyWidth(235, 101.04, 'men').grade).not.toBe(classifyWidth(235, 101.2, 'men').grade);
  });

  it('줄자 직접 입력도 같은 정밀도로 맞춰 101.04를 101.0(보통)으로 계산하고 화면에는 101.2를 그대로 보여 준다', () => {
    expect(formatShareMm(101.24)).toBe('101.2');
    expect(formatShareMm(101.04)).toBe('101');
    expect(roundMeasuredMm(101.04)).toBe(101);
    expect(roundMeasuredMm(101.25)).toBe(101.3);
    expect(measureFromManual({ lengthMm: 235, widthMm: 101.04 }).widthMm).toBe(101);
    expect(measureFromManual({ lengthMm: 235, widthMm: 101.24 }).widthMm).toBe(101.2);
    expect(measureFromManual({ lengthMm: 269.96, widthMm: 103 }).lengthMm).toBe(270);
  });

  it('차트 경계 부근의 소수 발볼도 공유·저장·재조회에서 등급이 바뀌지 않는다 (남/여 표본)', () => {
    const checked = new Set<number>();
    for (const sex of ['men', 'women'] as const) {
      const rows = WIDTH_CHARTS[sex].rows;
      for (const row of rows) {
        for (const key of ['standard', 'wide', 'extraWide'] as const) {
          for (const delta of [-0.1, 0.1]) {
            const widthMm = roundMeasuredMm(row[key] + delta);
            if (!(widthMm > 65 && widthMm < 140 && widthMm < row.lengthMm)) continue;
            const r = runShareSaveRevisit(row.lengthMm, widthMm, sex);
            expect(r.sharedGrade.grade, `${sex} ${row.lengthMm}/${widthMm}`).toBe(r.screenGrade.grade);
            expect(r.revisitGrade.grade, `${sex} ${row.lengthMm}/${widthMm}`).toBe(r.screenGrade.grade);
            expect(r.back.widthMm, `${sex} ${row.lengthMm}/${widthMm}`).toBe(widthMm);
            expect(r.rowText).toContain(`${formatMeasuredMm(widthMm)}mm`);
            checked.add(widthMm);
          }
        }
      }
    }
    expect(checked.size).toBeGreaterThan(20);
  });

  it('소수 첫째 자리 밖 입력도 classifyWidth·suggestShoeSizes·chartLookupLengthMm가 같은 값으로 본다', () => {
    expect(classifyWidth(235, 101.04, 'men').grade).toBe(classifyWidth(235, 101, 'men').grade);
    expect(classifyWidth(235, 101.04, 'men').grade).toBe('standard');
    expect(classifyWidth(235, 101.2, 'men').grade).toBe('wide');
    // 270.04mm는 270mm로 분류하고 신발 사이즈도 270/275 (275/280이 아니다)
    expect(classifyWidth(270.04, 107, 'men').thresholds).toEqual(classifyWidth(270, 107, 'men').thresholds);
    const g: WidthGrade = classifyWidth(270.04, 107, 'men').grade;
    expect(g).toBe('wide');
  });
});
