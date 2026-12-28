import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import mockJson from '../data/snapshot.mock.json';
import type { Snapshot } from '../data/types';
import { evidenceCountsForGrade } from '../../scripts/lib/page-meta.mjs';
import { brandReportOf } from './brand-report';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;

describe('brandReportOf — 브랜드별 발볼 사각지대 비교', () => {
  it('모델이 2개 이상인 브랜드 5곳의 분모·분자·비율이 실제 스냅샷과 맞는다', () => {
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

  it('각 줄의 확인 수 = 제조사 공식·판매처·과거 확인 합이고, 분모 = 다섯 등급 합이다', () => {
    const d = brandReportOf(live);
    for (const row of d.rows) {
      const models = live.models.filter((m) => m.brand === row.brand);
      const c = evidenceCountsForGrade(models, 'men', 'wide');
      expect(row.total).toBe(models.length);
      expect(row.confirmed).toBe(c.official + c.retailer + c.past_record);
      expect(row.confirmed).toBe(row.official + row.retailer + row.pastRecord);
      expect(row.total).toBe(row.official + row.retailer + row.pastRecord + row.unconfirmed + row.none + row.otherWide);
      expect(row.pct).toBe(Math.round((row.confirmed / row.total) * 100));
    }
    // 남성 2E 기준 28개 전체 확인 수 13개와 브랜드 합이 같다
    const sumConfirmed = d.rows.reduce((n, r) => n + r.confirmed, 0) + d.minor.reduce((n, r) => n + r.confirmed, 0);
    expect(sumConfirmed).toBe(13);
    expect(d.rows.reduce((n, r) => n + r.total, 0) + d.minor.reduce((n, r) => n + r.total, 0)).toBe(28);
  });

  it('비율 내림차순으로 정렬되고 1위·꼴찌와 한 줄 인사이트가 실제 값이다', () => {
    const d = brandReportOf(live);
    const pcts = d.rows.map((r) => r.pct);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    expect(d.top?.brand).toBe('호카');
    expect(d.low?.brand).toBe('아디다스');
    expect(d.insight).toBe(
      '이 28개 모델 안에서, 모델이 2개 이상인 브랜드 5곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 호카(3개 중 3개, 100%)이고, 가장 낮은 브랜드는 아디다스(4개 중 1개, 25%)예요. 나머지 나이키·ASICS·뉴발란스도 50%예요.',
    );
    // 표본 28개 안에서만 집계하고 · 남성 2E 기준 · 일반화 금지
    expect(d.insight).toContain('이 28개 모델 안에서');
    expect(d.insight).toContain('남성 2E 기준');
    expect(d.basisNote).toContain('모델 28개 안에서만 집계');
    expect(d.basisNote).toContain('남성 2E 기준');
    expect(d.basisNote).toContain('모델이 1개뿐인 브랜드 3곳');
    expect(d.basisNote).toContain('표본 밖의 모델이나 브랜드 전체 제품군을 비교한 건 아니에요');
    expect(d.basisNote).not.toContain('습니다');
    expect(d.insight).not.toContain('습니다');
  });

  it('샘플(MOCK)에서도 모델 합이 전체와 같고 예외 없이 돌아간다', () => {
    const d = brandReportOf(mock);
    const sum = d.rows.reduce((n, r) => n + r.total, 0) + d.minor.reduce((n, r) => n + r.total, 0);
    expect(sum).toBe(mock.models.length);
    expect(d.basisNote).not.toContain('습니다');
  });
});
