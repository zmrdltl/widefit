import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import mockJson from '../data/snapshot.mock.json';
import type { Snapshot } from '../data/types';
import { evidenceCountsForGrade } from '../../scripts/lib/page-meta.mjs';
import { brandReportOf } from './brand-report';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('brandReportOf — 브랜드별 발볼 사각지대 비교', () => {
  it.skipIf(!IS_BASELINE_WEEK)('모델이 2개 이상인 브랜드 5곳의 분모·분자·비율이 2026-52주 스냅샷과 맞는다 [고정]', () => {
    const d = brandReportOf(live);
    expect(d.rows.map((r) => r.brand)).toEqual(['호카', '나이키', 'ASICS', '뉴발란스', '아디다스']);
    const byBrand = Object.fromEntries(d.rows.map((r) => [r.brand, r]));
    expect(byBrand['호카']).toMatchObject({ total: 3, confirmed: 3, pct: 100 });
    expect(byBrand['나이키']).toMatchObject({ total: 8, confirmed: 4, pct: 50 });
    expect(byBrand['ASICS']).toMatchObject({ total: 6, confirmed: 3, pct: 50 });
    expect(byBrand['뉴발란스']).toMatchObject({ total: 4, confirmed: 2, pct: 50 });
    expect(byBrand['아디다스']).toMatchObject({ total: 4, confirmed: 1, pct: 25 });
    expect(d.minor).toHaveLength(3);
    expect(d.minor.map((r) => r.brand)).toEqual(expect.arrayContaining(['리복', '온', '노스랜드']));
    expect(d.totalModels).toBe(28);
    expect(d.weekBadge).toBe('2026-52주 (2026-12-20 기준)');
  });

  it('주요 브랜드는 모델 2개 이상·비율 내림차순, 전체 모델 수와 측정 주가 스냅샷과 맞는다 [일반]', () => {
    const d = brandReportOf(live);
    expect(d.rows.every((r) => r.total >= 2)).toBe(true);
    expect(d.minor.every((r) => r.total < 2)).toBe(true);
    expect(d.rows.reduce((n, r) => n + r.total, 0) + d.minor.reduce((n, r) => n + r.total, 0)).toBe(live.models.length);
    const pcts = d.rows.map((r) => r.pct);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    expect(d.totalModels).toBe(live.models.length);
    expect(d.weekBadge).toBe(`${live.meta.edition} (${live.meta.weekStart} 기준)`);
  });

  it('각 줄의 확인 수 = 제조사 공식·판매처·과거 확인 합이고, 분모 = 다섯 등급 합이다', () => {
    const d = brandReportOf(live);
    const brandNameOf = (m: (typeof live.models)[number]) => String(m.brand ?? '').trim() || '브랜드 미상';
    for (const row of d.rows) {
      const models = live.models.filter((m) => brandNameOf(m) === row.brand);
      const c = evidenceCountsForGrade(models, 'men', 'wide');
      expect(row.total).toBe(models.length);
      expect(row.confirmed).toBe(c.official + c.retailer + c.past_record);
      expect(row.confirmed).toBe(row.official + row.retailer + row.pastRecord);
      expect(row.total).toBe(row.official + row.retailer + row.pastRecord + row.unconfirmed + row.none + row.otherWide);
      expect(row.pct).toBe(Math.round((row.confirmed / row.total) * 100));
    }
    // 남성 2E 기준 전체 확인 수와 브랜드 합이 같다
    const totalEvidence = evidenceCountsForGrade(live.models, 'men', 'wide');
    const expectedConfirmed = totalEvidence.official + totalEvidence.retailer + totalEvidence.past_record;
    const sumConfirmed = d.rows.reduce((n, r) => n + r.confirmed, 0) + d.minor.reduce((n, r) => n + r.confirmed, 0);
    expect(sumConfirmed).toBe(expectedConfirmed);
    expect(d.rows.reduce((n, r) => n + r.total, 0) + d.minor.reduce((n, r) => n + r.total, 0)).toBe(live.models.length);
  });

  it('비율 내림차순으로 정렬되고, 1위·꼴찌와 한 줄 인사이트가 실제 값이다 [일반]', () => {
    const d = brandReportOf(live);
    const pcts = d.rows.map((r) => r.pct);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    if (d.rows.length > 0) {
      expect(d.top?.brand).toBe(d.rows[0]?.brand);
      expect(d.top?.pct).toBe(Math.max(...pcts));
      expect(d.low?.brand).toBe(d.rows[d.rows.length - 1]?.brand);
      expect(d.low?.pct).toBe(Math.min(...pcts));
      expect(d.insight).toContain(d.top!.brand);
      expect(d.insight).toContain(`이 ${live.models.length}개 모델 안에서`);
      if (d.rows.length > 1) expect(d.insight).toContain(d.low!.brand);
      expect(d.insight).toContain('남성 2E 기준');
    }
    expect(d.basisNote).toContain(`모델 ${live.models.length}개 안에서만 집계`);
    expect(d.basisNote).toContain('AI가 추천한 러닝화 중 두 곳 이상');
    expect(d.basisNote).toContain('남성 2E 기준');
    if (d.minor.length > 0) expect(d.basisNote).toContain(`모델이 1개뿐인 브랜드 ${d.minor.length}곳`);
    expect(d.basisNote).toContain('표본 밖의 모델이나 브랜드 전체 제품군을 비교한 건 아니에요');
    expect(d.basisNote).not.toContain('습니다');
    // 'AI 6곳' 숫자와 AI 이름 나열은 쓰지 않는다
    expect(d.basisNote).not.toContain('AI 6곳');
    expect(d.basisNote).not.toContain('6곳');
    if (live.panel?.length) expect(d.basisNote).not.toContain(live.panel[0]!.name);
    expect(d.insight).not.toContain('습니다');
  });

  it.skipIf(!IS_BASELINE_WEEK)('1위 호카·꼴찌 아디다스와 한 줄 인사이트가 2026-52주 값이다 [고정]', () => {
    const d = brandReportOf(live);
    expect(d.top?.brand).toBe('호카');
    expect(d.low?.brand).toBe('아디다스');
    expect(d.insight).toBe(
      '이 28개 모델 안에서, 모델이 2개 이상인 브랜드 5곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 호카(3개 중 3개, 100%)이고, 가장 낮은 브랜드는 아디다스(4개 중 1개, 25%)예요. 나머지 나이키·ASICS·뉴발란스도 50%예요.',
    );
  });

  it('샘플(MOCK)에서도 모델 합이 전체와 같고 예외 없이 돌아간다', () => {
    const d = brandReportOf(mock);
    const sum = d.rows.reduce((n, r) => n + r.total, 0) + d.minor.reduce((n, r) => n + r.total, 0);
    expect(sum).toBe(mock.models.length);
    expect(d.basisNote).not.toContain('습니다');
  });
});
