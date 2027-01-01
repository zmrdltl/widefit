import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildStaticPages, fitShareSpecs } from '../build-static-pages.mjs';
import { describe, expect, it } from 'vitest';
import { modelRuler, coverageLabel, fitSizes, sizeCoverage, compareGradeFilter, comparisonTitle, answerFit, answerStatus, fitChange, fitHeadline, panelStatus } from './answer-fit.mjs';
import { buildAnswerFitHtml, buildHeroFindingHtml, syncIndexHtmlMeta, writeSeoFiles } from '../write-seo-files.mjs';
import { mountFit } from '../../src/ui/answer-fit.ts';
import { readQuestionPage } from './question-coverage.mjs';
import { decideRefresh } from '../weekly-refresh.mjs';

const week = day => JSON.parse(readFileSync(new URL(`../../data/genrank-2026-12-${day}.snapshot.json`, import.meta.url), 'utf8'));
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const current = week(27);
const prior = week(20);

describe('질문·답변·패널 연결 검증', () => {
  it.each([
    ['패널 객체', s => { s.panel = {}; }],
    ['패널 null 행', s => { s.panel[0] = null; }],
    ['모델 null 행', s => { s.models[0] = null; }],
    ['답변 null 행', s => { s.answers[0] = null; }],
    ['답변 객체', s => { s.answers = {}; }],
    ['질문 null 행', s => { s.questions[0] = null; }],
    ['질문 객체', s => { s.questions = {}; }],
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
    expect(() => syncIndexHtmlMeta(html, bad, prior)).toThrow(
      expect.objectContaining({code: 'SNAPSHOT_INCONSISTENT'}));
    expect(answerStatus(bad)).toBe('inconsistent');
    expect(answerFit(bad, '2E', 270)).toBeNull();
    expect(sizeCoverage(bad)).toBeNull();
    expect(buildAnswerFitHtml(bad)).toContain('비교를 보류');
    expect(buildHeroFindingHtml(bad)).not.toContain('AI별로는');
    const container = { textContent: '' };
    mountFit(container, bad, prior).update();
    expect(container.textContent).toContain('비교를 보류');
    expect(decideRefresh(prior, bad)).toMatchObject({ changed: false, reason: 'candidate_invalid' });
  });

  it('잘못된 스냅샷은 첫 HTML, 사이트맵, 메타, 기존 상세 페이지를 건드리지 않는다', () => {
    const root = mkdtempSync(join(tmpdir(), 'widefit-guard-'));
    try {
      for (const dir of ['src/data','public','dist/model']) mkdirSync(join(root, dir), {recursive: true});
      const bad = structuredClone(current);
      bad.answers[0] = null;
      const input = join(root, 'src/data/snapshot.json');
      writeFileSync(input, JSON.stringify(bad));
      const files = { 'index.html': html, 'public/sitemap.xml':'sitemap', 'public/robots.txt':'robots',
        'public/snapshot-meta.json':'meta', 'dist/index.html':'/widefit/assets/', 'dist/model/index.html':'last-good' };
      for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
      for (const run of [() => writeSeoFiles(root), () => buildStaticPages(join(root,'dist'), input)]) {
        expect(run).toThrow(expect.objectContaining({code:'SNAPSHOT_INCONSISTENT'}));
        for (const [name, text] of Object.entries(files)) expect(readFileSync(join(root, name),'utf8')).toBe(text);
      }
      expect(syncIndexHtmlMeta(html, current, bad)).not.toContain('finding-prev');
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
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

describe('질문 수집 완결성', () => {
  it.each([
    {total: 3}, {pagination: {total_count: 3}}, {has_more: true}, {meta: {next_cursor: 'page2'}},
    {pagination: {offset: 2}}, {page: 2}, {total_pages: 2},
  ])('뒷장 또는 누락이 있는 목록은 저장하지 않는다 %o', meta => {
    expect(() => readQuestionPage({questions: [{slug:'a'},{slug:'b'}], ...meta})).toThrow();
  });

  it('총수가 없이 한도에 도달한 페이지와 중복도 보류한다', () => {
    expect(() => readQuestionPage({questions: [{slug:'a'}]}, 1)).toThrow();
    expect(() => readQuestionPage({questions: [{slug:'a'}, {slug:'a'}]})).toThrow();
  });

  it('질문과 모든 답변을 빼고 투표·통계를 다시 맞춰도 목록 증거와 직전 주로 잡아낸다', () => {
    const next = structuredClone(current);
    const id = next.questions.find(q => q.role === 'shoe').id;
    next.questions = next.questions.filter(q => q.id !== id);
    next.answers = next.answers.filter(a => a.questionId !== id);
    for (const model of next.models) {
      model.aiIds = [...new Set(next.answers.filter(a => a.modelSlugs.includes(model.entitySlug)).map(a => a.aiId))];
      model.aiCount = model.aiIds.length;
    }
    next.models = next.models.filter(m => m.aiCount >= next.stats.minAiCount);
    const keep = new Set(next.models.map(m => m.entitySlug));
    for (const a of next.answers) a.modelSlugs = a.modelSlugs.filter(slug => keep.has(slug));
    Object.assign(next.stats, {
      shoeQuestionCount: next.stats.shoeQuestionCount - 1,
      shoeAnswers: next.answers.length, shoeWideAny: next.answers.filter(a => a.wideMention).length,
      shoeWideGrade: next.answers.filter(a => a.gradeMention).length,
    });
    expect(next.answers.length).toBe(30);
    next.meta.questionCoverage = {active: current.questions.map(q => q.id), retired: []};
    expect(answerStatus(next)).toBe('inconsistent');
    expect(decideRefresh(prior, next).changed).toBe(false);
    next.meta.questionCoverage.active = next.questions.map(q => q.id);
    expect(answerStatus(next)).toBe('ok'); // 이 주의 내부 합계만 보면 정상이다.
    expect(decideRefresh(prior, next)).toMatchObject({changed: false, detail:'incomplete_questions'});
    delete next.meta.questionCoverage;
    expect(decideRefresh(prior, next)).toMatchObject({changed: false, detail:'incomplete_questions'});
    const { retired } = readQuestionPage({questions: [...next.questions, {slug: id, status: 'retired'}]});
    next.meta.questionCoverage = {active: next.questions.map(q => q.id), retired};
    expect(decideRefresh(prior, next)).toMatchObject({changed: true});
  });

  it('새로 들어온 질문과 기존 목록을 함께 받아들인다', () => {
    const next = structuredClone(current);
    next.questions.push({...current.questions.find(q => q.role === 'gear'), id:'also-gear', slug:'also-gear'});
    next.meta.questionCoverage = {active: next.questions.map(q => q.id), retired: []};
    expect(decideRefresh(prior, next)).toMatchObject({changed: true});
  });
});

describe('발볼을 언급한 답과 등급이 적힌 답 비교', () => {
  it.each([
    ['2E', 270, false, 7, 4, 2, 3, 1],
    ['2E', 270, true, 6, 2, 1, 1, 1],
    ['4E', 270, false, 4, 2, 1, 2, 0],
    ['2E', 320, false, 0, 0, 0, 0, 0],
  ])('%s %imm 제조사 한정 %s · 답변과 모델을 별개로 센다', (code, mm, strict, h, m, h2, m2, lost) => {
    const comparison = compareGradeFilter(answerFit(current, code, mm, strict));
    const { broad, narrow, missed } = comparison;
    expect([broad.answers, broad.hits, broad.models.length]).toEqual([27, h, m]);
    expect([narrow.answers, narrow.hits, narrow.models.length]).toEqual([6, h2, m2]);
    expect(missed).toHaveLength(lost);
    if (lost) {
      expect(missed[0].hit.record.sku).toBe('1011C242.002');
      expect(missed[0].answers).toHaveLength(4);
      expect(missed[0].answers.every(a => a.wideMention && !a.gradeMention)).toBe(true);
    } else expect(comparisonTitle(comparison)).not.toContain('놓치는 모델');
  });

  it('같은 모델이 다른 답에 남으면 제외하고 발볼 미언급 답에만 나온 모델도 제외한다', () => {
    const r = answerFit(current, '2E', 270);
    const [x, y] = r.matches;
    const makeRow = (wideMention, gradeMention, hit) => ({answer:{wideMention, gradeMention}, matches:[hit]});
    const c = compareGradeFilter({matches:[x,y], rows:[makeRow(true,false,x),makeRow(true,true,x),makeRow(false,false,y)]});
    expect(c.missed).toEqual([]);
    expect(c.broad.models).toEqual([x]);
    expect(c.narrow.models).toEqual([x]);
  });

  it('등급 표기가 있지만 발볼 언급이 없는 모순은 집계 합계와 무관하게 보류한다', () => {
    const snap = week(27);
    snap.answers.find(a => a.gradeMention).wideMention = false;
    snap.stats.shoeWideAny--;
    expect(answerStatus(snap)).toBe('inconsistent');
  });
});

describe('폭별로 모델이 사라진 사이즈를 계산한다', () => {
  it('2E와 4E의 차이를 재고나 답변 수로 세지 않는다', () => {
    expect(fitSizes).toEqual(Array.from({length:29}, (_, i) => 210 + i * 5));
    const [two, four] = sizeCoverage(current);
    expect([two.comparable, four.comparable]).toEqual([11, 11]);
    expect([two.affected, four.affected]).toEqual([9, 0]);
    expect(two.sizes.filter(s => s.missing.length).map(s => s.mm)).toEqual(
      [250,255,260,265,270,275,280,285,290]);
    expect(two.sizes.find(s => s.mm === 270)).toEqual({
      mm:270, before:4, after:3, missing:['ASICS Novablast 6'],
    });
    expect(sizeCoverage(current, true)[0].sizes.find(s => s.mm === 270)).toMatchObject({before:2, after:1});
    for (const row of [two,four]) expect(buildAnswerFitHtml(current)).toContain(coverageLabel(row));
  });

  it('답변에 폭 단서가 없으면 0/0 대신 비교 보류로 표시한다', () => {
    const test = structuredClone(current);
    for (const a of test.answers) a.wideMention = a.gradeMention = false;
    for (const q of test.questions) if (q.role === 'shoe') q.wideMentionResponses = 0;
    test.stats.shoeWideAny = test.stats.shoeWideGrade = 0;
    for (const row of sizeCoverage(test)) {
      expect(row.comparable).toBe(0);
      expect(coverageLabel(row)).toContain('비교할 사이즈가 없어요');
    }
  });

  it('범위 중간과 끝을 따로 세고 이전 주의 기록을 재사용하지 않는다', () => {
    const next = structuredClone(current);
    const range = next.models.find(m => m.name === 'ASICS Novablast 6').wide.optionRanges['2E'];
    Object.assign(range, {minMm:263, maxMm:276});
    const changed = sizeCoverage(next)[0];
    expect(changed.sizes.filter(s => s.missing.length).map(s => s.mm)).toEqual([265,270,275]);
    expect(changed.affected).toBe(3);
    expect(sizeCoverage(current)[0].affected).toBe(9);
  });
});

describe('제품 눈금과 개인 조건 공유', () => {
  it('두 주와 두 출처의 모든 치수에서 범위·폭 표기·고유 주소가 답변별 계산과 같다',()=>{
    for (const snap of [prior,current]) {
      const specs=fitShareSpecs(snap);
      expect(new Set(specs.map(row=>row.canonical)).size).toBe(116);
      for (const {filter,code,mm,inside,finding} of specs) {
        const official=filter.endsWith('-official');
        const fit=answerFit(snap,code,mm,official);
        const ruler=modelRuler(snap,code,mm,official);
        expect(inside).toBe(fit.matches.length);
        expect(ruler.entries.filter(x=>x.inside).map(x=>x.id)).toEqual(fit.matches.map(x=>x.model.id));
        const lost=compareGradeFilter(fit).missed.map(x=>x.hit.model.name);
        expect(ruler.entries.filter(x=>x.missed).map(x=>x.name)).toEqual(lost);
        for (const name of lost) expect(finding).toContain(name);
        expect(ruler.start).toBeLessThan(mm);
        expect(ruler.end).toBeGreaterThan(mm);
      }
    }
  });
  it('범위 밖인 신발을 폭 등급 때문에 누락된 신발로 세지 않는다',()=>{
    const ruler=modelRuler(current,'2E',295);
    expect(ruler.entries.find(x=>x.name==='ASICS Novablast 6')).toMatchObject({inside:false,missed:false});
    expect(ruler.entries.filter(x=>x.inside)).toHaveLength(2);
  });
  it('제조사 외 기록과 잘못된 규격을 거른다',()=>{
    expect(modelRuler(current,'2E',270,true).entries.every(e=>e.source==='official')).toBe(true);
    expect(modelRuler(current,'2E',271)).toBeNull();
    expect(modelRuler(current,'D',270)).toBeNull();
  });
});
