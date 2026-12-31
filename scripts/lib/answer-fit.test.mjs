import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerFit, answerStatus, fitChange, fitHeadline, panelStatus } from './answer-fit.mjs';
import { buildAnswerFitHtml, buildHeroFindingHtml } from '../write-seo-files.mjs';
import { decideRefresh } from '../weekly-refresh.mjs';

const week = day => JSON.parse(readFileSync(new URL(`../../data/genrank-2026-12-${day}.snapshot.json`, import.meta.url), 'utf8'));
const current = week(27);
const prior = week(20);

describe('질문·답변·패널 연결 검증', () => {
  it.each([
    ['문자열', s => { s.models[0].aiCount = '6'; }],
    ['NaN', s => { s.models[1].aiCount = NaN; }],
    ['음수', s => { for (const m of s.models) m.aiCount = -1; }],
    ['0 분모', s => { for (const m of s.models) m.aiTotal = m.aiCount = 0; }],
    ['혼합 분모', s => { for (const m of s.models) m.aiCount = 0; s.models[1].aiTotal = 2; }],
    ['분모 초과', s => { s.models[0].aiCount = 7; }],
    ['패널 ID 중복', s => { s.panel[0].id = s.panel[1].id; }],
    ['답변 누락', s => { s.answers.pop(); }],
    ['동일 질문·AI 중복', s => { s.answers[1] = s.answers[0]; }],
    ['모델 ID 중복', s => { s.models[0].id = s.models[1].id; }],
    ['모델 연결 중복', s => { s.answers[0].modelSlugs.push(s.answers[0].modelSlugs[0]); }],
    ['연결 유실', s => { s.answers[0].modelSlugs[0] = 'unknown'; }],
    ['AI 수와 실제 AI 목록 불일치', s => { s.models[0].aiIds.pop(); }],
    ['집계와 실제 응답 불일치', s => { s.answers[0].wideMention = false; }],
  ])('%s일 때 첫 HTML과 동적 집계를 모두 보류하고 캐시를 지킨다', (_, corrupt) => {
    const bad = structuredClone(current);
    corrupt(bad);
    expect(answerStatus(bad)).toBe('inconsistent');
    expect(answerFit(bad, '2E', 270)).toBeNull();
    expect(buildAnswerFitHtml(bad)).toContain('비교를 보류');
    expect(buildHeroFindingHtml(bad)).not.toContain('AI별로는');
    expect(decideRefresh(prior, bad)).toMatchObject({ changed: false, detail: 'incomplete_answers' });
  });

  it('추천 수가 모두 0이거나 기재되지 않은 경우를 별도로 구분한다', () => {
    for (const count of [0, null, undefined]) {
      const snap = structuredClone(current);
      for (const m of snap.models) m.aiCount = count;
      expect(panelStatus(snap)).toBe('no-data');
      expect(buildAnswerFitHtml(snap)).toContain('대조할 답변이 없어요');
    }
  });

  it('정상적인 다음 주에만 바꾸고 같은 주·구 주는 보존한다', () => {
    expect(decideRefresh(prior, current)).toMatchObject({ changed: true, reason: 'newer' });
    expect(decideRefresh(current, current)).toMatchObject({ changed: false, reason: 'same' });
    expect(decideRefresh(current, prior)).toMatchObject({ changed: false, reason: 'older' });
  });
});

describe('폭별 사이즈 대조 · 2026-53주', () => {
  it.each([
    ['2E', 270, false, 7, 4],
    ['2E', 270, true, 6, 2],
    ['4E', 270, false, 4, 2],
    ['4E', 250, false, 2, 1],
    ['2E', 320, false, 0, 0],
  ])('%s %imm, 제조사만 %s', (width, mm, strict, hits, models) => {
    const result = answerFit(current, width, mm, strict);
    expect(result.rows).toHaveLength(36);
    expect(result.mentioned).toBe(27);
    expect(result.hits).toBe(hits);
    expect(result.matches).toHaveLength(models);
  });

  it('정적 본문과 런타임은 같은 값을 쓰고 답변 안의 중복 신발을 합산하지 않는다', () => {
    const fit = answerFit(current, '2E', 270);
    const html = buildAnswerFitHtml(current);
    expect(html).toContain(fitHeadline(fit));
    for (const hit of fit.matches) expect(html).toContain(hit.model.name);
    const wide = fit.rows.filter(r => r.answer.wideMention);
    expect(wide.some(r => r.matches.length > 1)).toBe(true);
    expect(wide.filter(r => r.answer.questionId === 'sports-running-best-general-2')).toHaveLength(5);
    expect(wide.some(r => r.answer.questionId === 'sports-running-best-general-2' && r.matches.length)).toBe(false);
  });

  it('다른 성별·종료 링크·불완전 범위·다른 폭의 기록을 가져오지 않는다', () => {
    const test = structuredClone(current);
    const wide = test.models.find(m => m.name === '뉴발란스 1080 v15').wide;
    const matches = () => answerFit(test, '2E', 270).matches.map(r => r.model.name);
    const record = wide.optionEvidence['2E'].men;
    wide.optionEvidence['2E'] = {women: record};
    expect(matches()).not.toContain('뉴발란스 1080 v15');
    wide.optionEvidence['2E'].men = {...record, linkStatus:'closed'};
    expect(matches()).not.toContain('뉴발란스 1080 v15');
    wide.optionEvidence['2E'].men = record;
    wide.optionRanges['2E'].maxMm = null;
    expect(matches()).not.toContain('뉴발란스 1080 v15');
    delete wide.optionRanges['2E'];
    expect(matches()).not.toContain('뉴발란스 1080 v15');
    expect(answerFit(test, '4E', 270).matches.map(r => r.model.name)).toContain('뉴발란스 1080 v15');
  });

  it('주별 ID 비교는 링크가 끊긴 과거 근거를 제외하고, 이전 자료가 없으면 변동을 단정하지 않는다', () => {
    const now = answerFit(current, '2E', 270);
    const before = answerFit(prior, '2E', 270);
    expect(before.matches).toHaveLength(3);
    expect(fitChange(before, now).entered.map(hit => hit.model.name)).toEqual(['Brooks Adrenaline GTS']);
    expect(fitChange(null, now)).toBeNull();
  });
});
