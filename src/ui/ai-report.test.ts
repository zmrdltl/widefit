import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import mockJson from '../data/snapshot.mock.json';
import type { Snapshot } from '../data/types';
import { footEvidenceTier } from '../../scripts/lib/page-meta.mjs';
import { aiReportOf } from './ai-report';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('aiReportOf — AI별 발볼 넓은 신발 추천 비교', () => {
  it.skipIf(!IS_BASELINE_WEEK)('AI별로 모두 계산되고, 회차별 분모·분자·비율이 실제 스냅샷과 맞는다 [2026-52주 고정]', () => {
    const d = aiReportOf(live);
    expect(d.rows).toHaveLength(6);
    const byName = Object.fromEntries(d.rows.map((r) => [r.name, r]));
    expect(byName['Claude Haiku 5.5']).toMatchObject({ recommended: 19, wideConfirmed: 8, widePct: 42 });
    expect(byName['Gemini 3.5 Flash-Lite']).toMatchObject({ recommended: 13, wideConfirmed: 4, widePct: 31 });
    expect(byName['GPT-6 Luna']).toMatchObject({ recommended: 13, wideConfirmed: 5, widePct: 38 });
    expect(byName['Google AI Overviews']).toMatchObject({ recommended: 15, wideConfirmed: 7, widePct: 47 });
    expect(byName['Naver AI Tab']).toMatchObject({ recommended: 11, wideConfirmed: 5, widePct: 45 });
    expect(byName['Naver AI Briefing']).toMatchObject({ recommended: 14, wideConfirmed: 7, widePct: 50 });
    expect(d.totalModels).toBe(28);
    expect(d.weekBadge).toBe('2026-52주 (2026-12-20 기준)');
  });

  it('분모 합 = 모델별 aiCount 합, 각 줄의 확인 수 = 공식·판매처·과거 확인 합', () => {
    const d = aiReportOf(live);
    const sumAiCount = live.models.reduce((n, m) => n + m.aiCount, 0);
    const sumRecommended = d.rows.reduce((n, r) => n + r.recommended, 0);
    expect(sumRecommended).toBe(sumAiCount);

    for (const row of d.rows) {
      const models = live.models.filter((m) => (m.aiIds ?? []).includes(row.aiId));
      const wide = models.filter((m) => {
        const t = footEvidenceTier(m.wide, 'men', 'wide');
        return t === 'official' || t === 'retailer' || t === 'past_record';
      });
      expect(row.recommended).toBe(models.length);
      expect(row.wideConfirmed).toBe(wide.length);
      expect(row.wideConfirmed).toBe(row.official + row.retailer + row.pastRecord);
      expect(row.recommended).toBe(row.official + row.retailer + row.pastRecord + row.unconfirmed + row.none);
      expect(row.widePct).toBe(Math.round((row.wideConfirmed / row.recommended) * 100));
    }
  });

  it('비율 내림차순으로 정렬되고, 1위·꼴찌와 한 줄 인사이트가 실제 값이다 [일반]', () => {
    const d = aiReportOf(live);
    const pcts = d.rows.map((r) => r.widePct);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    expect(d.totalModels).toBe(live.models.length);
    expect(d.weekBadge).toBe(`${live.meta.edition} (${live.meta.weekStart} 기준)`);
    if (d.rows.length > 0) {
      expect(d.top?.widePct).toBe(Math.max(...pcts));
      expect(d.top?.wideConfirmed).toBe(d.rows[0]?.wideConfirmed);
      expect(d.low?.widePct).toBe(Math.min(...pcts));
      expect(d.mostConfirmed?.wideConfirmed).toBe(Math.max(...d.rows.map((r) => r.wideConfirmed)));
      expect(d.insight).toContain(d.top!.name);
      expect(d.insight).toContain(d.low!.name);
      expect(d.insight).toContain(`이 ${live.models.length}개 모델 안에서`);
      // 빈도(절대 개수)와 비율을 섞지 않는다 — '가장 자주 추천' 표현 금지
      expect(d.insight).not.toContain('가장 자주');
      expect(d.insight).not.toContain('가장 적게');
      expect(d.insight).toContain('비율이 가장 높은 AI');
      expect(d.insight).toContain('비율이 가장 낮은 AI');
    }
    expect(d.basisNote).toContain(`모델 ${live.models.length}개`);
    expect(d.basisNote).toContain('남성 2E 기준');
    expect(d.basisNote).toContain('AI가 추천한 러닝화 중 두 곳 이상');
    expect(d.basisNote).toContain('표본 밖의 모델이나 AI 서비스 전체 성능을 비교한 건 아니에요');
    expect(d.basisNote).not.toContain('습니다');
    // 'AI 6곳' 숫자와 AI 이름 나열은 쓰지 않는다
    expect(d.basisNote).not.toContain('AI 6곳');
    expect(d.basisNote).not.toContain('6곳');
    if (live.panel?.length) expect(d.basisNote).not.toContain(live.panel[0]!.name);
    // 패널에 있는 AI만 행으로 나온다
    const panelIds = new Set((live.panel ?? []).map((p) => p.id));
    for (const row of d.rows) expect(panelIds.has(row.aiId)).toBe(true);
  });

  it.skipIf(!IS_BASELINE_WEEK)('1위·꼴찌·개수 1위와 한 줄 인사이트가 2026-52주 값이다 [2026-52주 고정]', () => {
    const d = aiReportOf(live);
    expect(d.top?.name).toBe('Naver AI Briefing');
    expect(d.low?.name).toBe('Gemini 3.5 Flash-Lite');
    expect(d.mostConfirmed?.name).toBe('Claude Haiku 5.5');
    expect(d.mostConfirmed?.wideConfirmed).toBe(8);
    expect(d.top?.wideConfirmed).toBe(7);
    expect(d.insight).toBe(
      '이 28개 모델 안에서, 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 Naver AI Briefing(14개 중 7개, 50%)이고, 비율이 가장 낮은 AI는 Gemini 3.5 Flash-Lite(13개 중 4개, 31%)예요. (확인된 모델 개수는 Claude Haiku 5.5가 8개로 가장 많아요.)',
    );
  });

  it('모델별 aiIds는 패널에 있는 AI만 담고, aiCount와 길이가 같다', () => {
    const panelIds = new Set((live.panel ?? []).map((p) => p.id));
    for (const m of live.models) {
      expect(Array.isArray(m.aiIds)).toBe(true);
      expect(m.aiIds?.length).toBe(m.aiCount);
      for (const id of m.aiIds ?? []) expect(panelIds.has(id)).toBe(true);
    }
  });

  it('샘플(MOCK)처럼 aiIds가 없으면 빈 성적표를 안전하게 돌려준다', () => {
    const d = aiReportOf(mock);
    expect(d.rows).toEqual([]);
    expect(d.top).toBeNull();
    expect(d.mostConfirmed).toBeNull();
    expect(d.insight).toBe('');
  });
});
