import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth } from '../lib/grade';
import { crossEvidenceCounts, crossEvidenceNote, crossMentionNote, crossSourceNote, filterButtonLabel, modelAiBadgeText } from './cross-table';
import {
  evidenceAvailabilityNote,
  evidenceLinkCounts,
  evidenceLinkStatusLabel,
  evidenceLinkText,
  evidenceRecordLinkText,
  evidenceReferenceText,
  evidenceScopeNote,
  evidenceViewOf,
  resolveEvidenceForGrade,
  resolveOptionEvidence,
} from '../../scripts/lib/page-meta.mjs';

const live = liveJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('filterButtonLabel — 발볼 필터 버튼 문구', () => {
  it('측정 전에는 발볼 넓은 버전 있는 신발을 안내한다', () => {
    expect(filterButtonLabel(null)).toBe('발볼 넓은 버전 있는 신발');
  });

  it('남성 넓음(2E)·아주 넓음(4E)은 그 코드를 그대로 쓴다', () => {
    expect(filterButtonLabel(classifyWidth(268, 107, 'men'))).toBe('발볼 넓은 버전(2E)이 나오는 신발');
    expect(filterButtonLabel(classifyWidth(270, 118, 'men'))).toBe('발볼 넓은 버전(4E)이 나오는 신발');
  });

  it('여성은 B·D·2E 코드로 바꿔 말한다 (남성 4E를 쓰지 않는다)', () => {
    expect(filterButtonLabel(classifyWidth(250, 95, 'women'))).toBe('여성 발볼 넓은 버전(2E)이 나오는 신발');
    expect(filterButtonLabel(classifyWidth(250, 91, 'women'))).toBe('여성 발볼 넓은 버전(D)이 나오는 신발');
    expect(filterButtonLabel(classifyWidth(250, 88, 'women'))).toBe('여성 보통(B) 폭 기준으로 보기');
    expect(filterButtonLabel(classifyWidth(250, 84, 'women'))).toBe('여성 좁음(2A) 폭 기준으로 보기');
  });

  it('남성 보통·좁음은 폭 기준으로 보기라고 말한다', () => {
    expect(filterButtonLabel(classifyWidth(270, 104, 'men'))).toBe('보통(D) 폭 기준으로 보기');
    expect(filterButtonLabel(classifyWidth(270, 96, 'men'))).toBe('좁음(B) 폭 기준으로 보기');
  });
});

describe("첫 화면·메타 문구 — 어려운 '와이드 없는 / 와이드 옵션' 0건", () => {
  const hero = html.slice(html.indexOf('<div class="hero">'), html.indexOf('</header>'));

  it('index.html 전체에 "와이드 없는"과 "와이드 옵션"이 없다', () => {
    expect(html).not.toContain('와이드 없는');
    expect(html).not.toContain('와이드 옵션');
  });

  it('첫 문장에 대상과 용도를 밝히고 내 폭으로 비교한 뒤 사진 측정으로 이어진다', () => {
    expect(hero).toContain('내 발볼로 고르는');
    expect(hero).toContain('<mark>AI 추천 러닝화</mark>');
    expect(hero.indexOf('id="fit"')).toBeGreaterThan(hero.indexOf('</h1>'));
    expect(hero.indexOf('class="hero-cta"')).toBeGreaterThan(hero.indexOf('id="fit"'));
    expect(hero).toContain('신발 상자 라벨');
    expect(hero).toContain('사진 한 장');
    expect(hero).not.toContain('AI 6곳');
    // 첫 제목에는 고정 수를 넣지 않는다. 예시의 분모는 주별로 28개일 수도 있다.
    expect(hero.slice(0, hero.indexOf('</h1>'))).not.toMatch(/\d+개/);
    expect(hero).toContain(`AI 추천 ${live.models.length}개 중`);
    expect(hero).not.toContain('width-key');
    // 남성 근거로 쓰지 않는다고 밝힌 다른 옵션의 참고 링크는 보존한다.
    const primary = hero.replace(/<a [^>]*>다른 옵션 참고: [^<]*<\/a>/g, '');
    expect(primary).not.toContain('여성');
  });
});

describe('crossSourceNote — 출처 접힘 영역의 선정 기준 문장', () => {
  it('선정 기준과 전체 엔티티·별칭 제외를 밝힌다 [일반]', () => {
    const note = crossSourceNote(live);
    const shoeQuestions = live.questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
    const shoeAnswers = shoeQuestions.reduce((n, q) => n + q.responsesTotal, 0);
    const minAi = live.stats?.minAiCount ?? 2;
    expect(note).toContain(
      `러닝화 질문 ${shoeQuestions.length}개·답변 ${shoeAnswers}편에서 AI가 추천한 러닝화 중 ${minAi === 2 ? '두 곳' : `${minAi} 곳`} 이상의 AI가 추천한 모델 ${live.models.length}개를 골랐어요`,
    );
    // 'AI 6곳' 숫자만 보여 주는 말과 AI 이름 나열은 쓰지 않는다
    expect(note).not.toContain('AI 6곳');
    expect(note).not.toContain('6곳');
    if (live.panel?.length) expect(note).not.toContain(live.panel[0]!.name);
    if (live.stats?.shoeEntityCount) expect(note).toContain(`전체 엔티티 ${live.stats.shoeEntityCount}개 · 별칭 제외`);
    expect(note).toContain('발볼 넓은 사이즈 여부');
    expect(note).not.toContain('와이드 옵션');
    expect(note).not.toContain('물어보니');
  });

  it.skipIf(!IS_BASELINE_WEEK)('2곳 이상 선정 기준과 전체 엔티티 150개 · 별칭 제외를 2026-52주 값으로 밝힌다 [고정]', () => {
    const note = crossSourceNote(live);
    expect(live.stats?.minAiCount).toBe(2);
    expect(live.stats?.shoeEntityCount).toBe(150);
    expect(note).toContain('러닝화 질문 6개·답변 36편에서 AI가 추천한 러닝화 중 두 곳 이상의 AI가 추천한 모델 28개를 골랐어요');
    expect(note).toContain('전체 엔티티 150개 · 별칭 제외');
  });
});

describe('모델 행 배지 — 분모 없는 쉬운 말', () => {
  it('추천 5회·추천 4회처럼 분모 없는 말로 쓴다 [일반]', () => {
    const counts = live.models.map((m) => m.aiCount);
    expect(counts.length).toBeGreaterThan(0);
    expect(modelAiBadgeText(5)).toBe('추천 5회');
    expect(modelAiBadgeText(4)).toBe('추천 4회');
    for (const n of counts) {
      expect(modelAiBadgeText(n)).not.toContain('/');
      expect(modelAiBadgeText(n)).not.toContain('언급');
    }
  });

  it('정확한 추천 수는 출처 접힘 영역 문장에만 남긴다 [일반]', () => {
    const note = crossMentionNote(live);
    const minAi = live.stats?.minAiCount ?? 2;
    expect(note).toContain('AI별 모델 추천 수');
    expect(note).toContain(`선정 기준 ${minAi === 2 ? '두 곳' : `${minAi} 곳`} 이상`);
    expect(note).not.toContain('AI 6곳');
    for (const m of live.models) {
      expect(note).toContain(`${m.name} ${m.aiCount}/${m.aiTotal}`);
    }
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 값: 아식스 노바블라스트5 5/6 · 나이키 페가수스 41 4/6 [고정]', () => {
    const note = crossMentionNote(live);
    expect(note).toContain('아식스 노바블라스트5 5/6');
    expect(note).toContain('나이키 페가수스 41 4/6');
  });
});

describe('섹션 제목 3곳 — 일상어 라벨', () => {
  it('02·03 제목과 바로가기가 내 발에 맞는 신발 · 구매 전 꼭 확인할 것', () => {
    expect(html).toContain('<span>02</span> 내 발에 맞는 신발');
    expect(html).toContain('<span>03</span> 구매 전 꼭 확인할 것');
    expect(html).toContain('<h2 id="cross-title">내 발에 맞는 신발</h2>');
    expect(html).toContain('<h2 id="unspoken-title">구매 전 꼭 확인할 것</h2>');
    expect(html).not.toContain('AI 추천 × 발볼 교차표');
    expect(html).not.toContain('AI가 말하지 않은 것');
    expect(html).not.toContain('AI 언급');
  });
});

describe('근거 등급 — 제조사 공식 5 / 판매처 참고 7 / 과거 확인 1 / 확인 못 함 10 / 없음 5 분리', () => {
  it.skipIf(!IS_BASELINE_WEEK)('근거 등급별 모델 수가 5 · 7 · 1 · 10 · 5이고 5버킷 합이 28이다 [2026-52주 고정]', () => {
    expect(crossEvidenceCounts(live)).toEqual({
      official: 5,
      retailer: 7,
      past_record: 1,
      unconfirmed: 10,
      none: 5,
      otherWide: 0,
    });
    const c = crossEvidenceCounts(live);
    expect(c.official + c.retailer + c.past_record + c.unconfirmed + c.none + c.otherWide).toBe(28);
    expect(live.models.length).toBe(28);
  });

  it('버킷 합이 전체 모델 수와 같고, 근거 접힘 문구가 다섯 등급을 나눠 세며 확인 못 함은 참고 링크라고 밝힌다 [일반]', () => {
    const c = crossEvidenceCounts(live);
    expect(c.official + c.retailer + c.past_record + c.unconfirmed + c.none + c.otherWide).toBe(live.models.length);
    const note = crossEvidenceNote(live);
    expect(note).toContain(`제조사 공식 ${c.official}개`);
    expect(note).toContain(`판매처 참고 ${c.retailer}개`);
    expect(note).toContain(`과거 확인 ${c.past_record}개`);
    expect(note).toContain(`확인 못 함 ${c.unconfirmed}개`);
    expect(note).toContain(`없음 ${c.none}개`);
    expect(note).toContain('검증 근거가 아니라 참고 링크');
    const l = evidenceLinkCounts(live);
    expect(note).toContain(`정상 ${l.normal}개`);
    expect(note).toContain(`스토어 운영 종료 안내 ${l.closed}개`);
    expect(note).toContain(`접근 차단(403) ${l.blocked}개`);
    expect(note).toContain(`응답 시간 초과 ${l.timeout}개`);
  });

  it('확인한 모델은 https 근거 URL·확인일이 있고, 미확인 모델은 verified=false·옵션 없음이다 [일반]', () => {
    for (const m of live.models) {
      const options = m.wide.options.filter((o) => o.trim().length > 0);
      if (m.wide.verified) {
        expect(typeof m.wide.sourceUrl).toBe('string');
        expect(m.wide.sourceUrl!.length).toBeGreaterThan(10);
        expect(m.wide.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      if (m.wide.sourceKind === 'none') {
        expect(m.wide.verified).toBe(false);
        expect(options).toEqual([]);
        // 이번 주에 새로 등장해 아직 확인표에 없는 모델은 근거 URL·확인일이 없을 수 있다(있으면 형식은 지킨다)
        if (m.wide.sourceUrl != null) expect(m.wide.sourceUrl).toMatch(/^https:\/\//);
        if (m.wide.checkedAt != null) expect(m.wide.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      } else {
        expect(m.wide.verified).toBe(true);
      }
    }
  });
});

describe.skipIf(!IS_BASELINE_WEEK)('근거 링크 상태·입증 범위 (2026-52주 고정)', () => {
  const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;

  it('링크 응답 상태: 정상 24 · 스토어 운영 종료 안내 1(본디 9) · 접근 차단(403) 2(아디다스) · 응답 시간 초과 1(레벨 v4)', () => {
    expect(evidenceLinkCounts(live)).toEqual({ normal: 24, closed: 1, blocked: 2, timeout: 1 });
    expect(bySlug('호카-본디-9').wide.linkStatus).toBe('closed');
    expect(evidenceLinkStatusLabel(bySlug('호카-본디-9').wide)).toBe('현재 링크 상태: 스토어 운영 종료 안내');
    expect(bySlug('호카-본디-9').wide.note).toContain('현재 운영되고 있지 않습니다.');
    expect(bySlug('아디다스-아디오스-프로-4').wide.linkStatus).toBe('blocked');
    expect(evidenceLinkStatusLabel(bySlug('아디다스-아디오스-프로-4').wide)).toBe('현재 링크 상태: 접근 차단(403)');
    expect(bySlug('adidas-adizero-evo-sl-2').wide.linkStatus).toBe('blocked');
    expect(evidenceLinkStatusLabel(bySlug('adidas-adizero-evo-sl-2').wide)).toBe('현재 링크 상태: 접근 차단(403)');
    expect(bySlug('뉴발란스-퓨어셀-레벨-v4').wide.linkStatus).toBe('timeout');
    expect(evidenceLinkStatusLabel(bySlug('뉴발란스-퓨어셀-레벨-v4').wide)).toBe('현재 링크 상태: 응답 시간 초과');
    expect(bySlug('뉴발란스-퓨어셀-레벨-v4').wide.note).toContain('MFCXCN4');
    // 상태가 없는 나머지 24개는 정상 응답(HTTP 200) 확인 — 상태 문구를 띄지 않는다
    expect(evidenceLinkStatusLabel(bySlug('아식스-노바블라스트5').wide)).toBeNull();
  });

  it('링크 입증 범위를 짧은 메모로 붙인다 — 부분 입증 5개 모델을 포함해 옵션이 있는 13개 모델 모두', () => {
    expect(evidenceScopeNote(bySlug('아식스-젤-님버스-28').wide)).toBe('링크 입증 범위: 남성 4E만 직접 입증(2E는 판매처 기준)');
    expect(evidenceScopeNote(bySlug('나이키-페가수스-41').wide)).toContain('일반·엑스트라 와이드만');
    expect(evidenceScopeNote(bySlug('나이키-레볼루션-시리즈-8').wide)).toContain('여성 와이드만');
    expect(evidenceScopeNote(bySlug('호카-클리프턴').wide)).toContain('남성 11 와이드만');
    expect(evidenceScopeNote(bySlug('뉴발란스-1080-v15').wide)).toBe('링크 입증 범위: 남성 2E·4E 공식 페이지 직접 확인(여성은 D만)');
    const wideModels = live.models.filter((m) => m.wide.options.some((o) => o.trim().length > 0));
    expect(wideModels.length).toBe(13);
    for (const m of wideModels) {
      expect(evidenceScopeNote(m.wide)).not.toBeNull();
    }
    // 옵션이 없는 모델에는 범위 메모가 없다
    for (const m of live.models.filter((mm) => mm.wide.options.length === 0)) {
      expect(evidenceScopeNote(m.wide)).toBeNull();
    }
  });

  it('출처 접힘 문구에 링크 접속 상태 4가지를 함께 센다', () => {
    const note = crossEvidenceNote(live);
    expect(note).toContain('링크 접속 상태: 정상 24개 · 스토어 운영 종료 안내 1개 · 접근 차단(403) 2개 · 응답 시간 초과 1개');
    expect(note).toContain('링크 하나가 직접 입증하는 범위는 모델마다 따로 적었어요');
  });
});

describe('옵션·성별별 근거 레코드(optionEvidence) — 링크 이름과 실제 대상이 100% 일치', () => {
  const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;
  const optionModels = live.models.filter((m) => m.wide.options.some((o) => o.trim().length > 0));
  const tiers = new Set(['official', 'retailer', 'past_record', 'unconfirmed']);

  it('옵션이 있는 모든 모델에 optionEvidence 레코드(url·label·sku·checkedAt·linkStatus·tier·note)가 있다 [일반]', () => {
    expect(optionModels.length).toBeGreaterThan(0);
    for (const m of optionModels) {
      const evidence = m.wide.optionEvidence;
      expect(evidence, m.entitySlug ?? m.id).toBeTruthy();
      for (const opt of m.wide.options) {
        const bySex = evidence![opt];
        expect(bySex, `${m.entitySlug} ${opt}`).toBeTruthy();
        for (const rec of Object.values(bySex!)) {
          expect(rec).toBeTruthy();
          for (const key of ['url', 'label', 'sku', 'checkedAt', 'linkStatus', 'tier', 'note']) {
            expect(Object.prototype.hasOwnProperty.call(rec, key), `${m.entitySlug} ${key}`).toBe(true);
          }
          expect(tiers.has(rec!.tier)).toBe(true);
          if (rec!.tier === 'official') {
            expect(rec!.url, `${m.entitySlug} 공식 링크`).toMatch(/^https:\/\//);
          }
          if (rec!.url) {
            expect(rec!.label, `${m.entitySlug} 링크 이름`).toBeTruthy();
            expect(evidenceRecordLinkText(rec)).toBe(rec!.label);
          } else {
            expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
          }
        }
      }
    }
  });

  it.skipIf(!IS_BASELINE_WEEK)('레볼루션 시리즈 8 남성 와이드 — 남성 원문 링크 없음 → 판매처 참고 링크 보기 금지, 참고 근거 원문 미확인 + 다른 옵션 참고: 여성 와이드 공식몰', () => {
    const m = bySlug('나이키-레볼루션-시리즈-8');
    const rec = resolveOptionEvidence(m.wide, '와이드', 'men');
    expect(rec.tier).toBe('retailer');
    expect(rec.url).toBeNull();
    expect(rec.fromOptionEvidence).toBe(true);
    expect(rec.sku).toBe('HQ1996-001');
    expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
    expect(evidenceLinkText(m.wide, 'men', 'wide')).toBe('참고 근거 원문 미확인');
    expect(evidenceLinkText(m.wide, 'men', 'wide')).not.toBe('판매처 참고 링크 보기');
    expect(rec.reference?.label).toBe('여성 와이드 공식몰');
    expect(evidenceReferenceText(rec.reference)).toBe('다른 옵션 참고: 여성 와이드 공식몰');
    expect(rec.reference?.url).toBe(m.wide.sourceUrl);
    expect(rec.reference?.url).toContain('nike.com/kr');
    // 여성 와이드는 공식 링크가 직접 입증
    const women = resolveOptionEvidence(m.wide, '와이드', 'women');
    expect(women.tier).toBe('official');
    expect(women.url).toBe(m.wide.sourceUrl);
    expect(women.label).toBe('여성 와이드 공식몰');
    const view = evidenceViewOf(m.wide, 'men', 'wide');
    expect(view.link).toBeNull();
    expect(view.missingText).toBe('참고 근거 원문 미확인');
    expect(view.reference?.text).toBe('다른 옵션 참고: 여성 와이드 공식몰');
    expect(view.tierLabel).toBe('판매처 참고');
  });

  it.skipIf(!IS_BASELINE_WEEK)('젤 님버스 28 남성 2E — 남성 2E 원문 링크 없음 → 참고 근거 원문 미확인 + 다른 옵션 참고: 남성 4E 공식몰 / 4E는 공식 링크', () => {
    const m = bySlug('아식스-젤-님버스-28');
    const rec = resolveOptionEvidence(m.wide, '2E', 'men');
    expect(rec.tier).toBe('retailer');
    expect(rec.url).toBeNull();
    expect(rec.sku).toBe('1011C144.251');
    expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
    expect(rec.reference?.label).toBe('남성 4E 공식몰');
    expect(evidenceReferenceText(rec.reference)).toBe('다른 옵션 참고: 남성 4E 공식몰');
    expect(rec.reference?.url).toBe('https://www.asics.co.kr/p/21907');
    const fourE = resolveOptionEvidence(m.wide, '4E', 'men');
    expect(fourE.tier).toBe('official');
    expect(fourE.url).toBe('https://www.asics.co.kr/p/21907');
    expect(fourE.label).toBe('남성 4E 공식몰');
    expect(fourE.sku).toBe('1011C145.251');
    const view2E = evidenceViewOf(m.wide, 'men', 'wide');
    expect(view2E.missingText).toBe('참고 근거 원문 미확인');
    expect(view2E.reference?.text).toBe('다른 옵션 참고: 남성 4E 공식몰');
    expect(view2E.tierLabel).toBe('판매처 참고');
    const view4E = evidenceViewOf(m.wide, 'men', 'extraWide');
    expect(view4E.tierLabel).toBe('제조사 공식');
    expect(view4E.link?.text).toBe('남성 4E 공식몰');
    expect(view4E.link?.url).toBe('https://www.asics.co.kr/p/21907');
  });

  it.skipIf(!IS_BASELINE_WEEK)('페가수스 41 남성 와이드 — 가이드는 엑스트라 와이드만 입증 → 참고 근거 원문 미확인 + 다른 옵션 참고: 엑스트라 와이드 가이드', () => {
    const m = bySlug('나이키-페가수스-41');
    const rec = resolveOptionEvidence(m.wide, '와이드', 'men');
    expect(rec.tier).toBe('retailer');
    expect(rec.url).toBeNull();
    expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
    expect(rec.reference?.label).toBe('엑스트라 와이드 가이드');
    expect(evidenceReferenceText(rec.reference)).toBe('다른 옵션 참고: 엑스트라 와이드 가이드');
    expect(rec.reference?.url).toBe('https://www.nike.com/kr/a/best-shoes-for-distance-running');
    const extra = resolveOptionEvidence(m.wide, '엑스트라 와이드', 'men');
    expect(extra.tier).toBe('official');
    expect(extra.url).toBe('https://www.nike.com/kr/a/best-shoes-for-distance-running');
    expect(extra.label).toBe('엑스트라 와이드 가이드');
    expect(extra.sku).toBe('FN4932-002');
    const view = evidenceViewOf(m.wide, 'men', 'wide');
    expect(view.missingText).toBe('참고 근거 원문 미확인');
    expect(view.reference?.text).toBe('다른 옵션 참고: 엑스트라 와이드 가이드');
  });

  it.skipIf(!IS_BASELINE_WEEK)('과거 기록·링크 접근 상태·실제 재고 분리 — 레벨 v4는 과거 기록상 확인(실제 재고 미확인)과 현재 링크 상태: 응답 시간 초과를 따로, 본디 9는 스토어 운영 종료 안내', () => {
    const level = bySlug('뉴발란스-퓨어셀-레벨-v4');
    const levelRec = resolveOptionEvidence(level.wide, '2E', 'men');
    expect(levelRec.unavailable).toBe(true);
    expect(levelRec.sku).toBe('MFCXCN4');
    expect(levelRec.linkStatus).toBe('timeout');
    expect(evidenceAvailabilityNote(levelRec, 270)).toBe('과거 기록상 270mm 포함(실제 재고 미확인)');
    expect(evidenceAvailabilityNote(levelRec)).toBe('과거 기록상 확인(실제 재고 미확인)');
    const levelView = evidenceViewOf(level.wide, 'men', 'wide');
    expect(levelView.availability).toBe('과거 기록상 확인(실제 재고 미확인)');
    expect(levelView.statusLine).toBe('현재 링크 상태: 응답 시간 초과');
    expect(levelView.statusLine).not.toContain('확인 범위 안');
    expect(levelView.metaText).toContain('품번 MFCXCN4');

    const bondi = bySlug('호카-본디-9');
    const bondiRec = resolveOptionEvidence(bondi.wide, '와이드', 'men');
    expect(bondiRec.tier).toBe('past_record');
    expect(bondiRec.unavailable).toBe(true);
    expect(bondiRec.url).toBe('https://brand.naver.com/hoka');
    expect(bondiRec.label).toBe('HOKA 공식 브랜드스토어(운영 종료 안내)');
    expect(bondiRec.sku).toBe('1162013');
    const bondiView = evidenceViewOf(bondi.wide, 'men', 'wide');
    expect(bondiView.availability).toBe('과거 기록상 확인(실제 재고 미확인)');
    expect(bondiView.statusLine).toBe('현재 링크 상태: 스토어 운영 종료 안내');
  });

  it('옵션·성별별 레코드의 등급과 링크 문구가 어긋나지 않는다 — 공식은 직접 링크, 직접 링크가 없으면 참고 근거 원문 미확인', () => {
    for (const m of optionModels) {
      for (const opt of m.wide.options) {
        for (const sex of ['men', 'women'] as const) {
          const rec = resolveOptionEvidence(m.wide, opt, sex);
          if (!rec.fromOptionEvidence) continue;
          if (rec.tier === 'official') {
            expect(rec.url, `${m.entitySlug} ${opt} ${sex} official`).toBeTruthy();
            expect(rec.label, `${m.entitySlug} ${opt} ${sex} official label`).toBeTruthy();
          }
          if (!rec.url) {
            expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
          } else {
            expect(evidenceRecordLinkText(rec)).toBe(rec.label);
          }
          // 옵션 등급과 같은 레코드의 tier가 같아야 한다
          expect(rec.tier).toBe(m.wide.optionTier?.[opt]?.[sex] ?? 'unconfirmed');
        }
      }
      // 모델 대표 등급도 같은 레코드에서 나온다
      expect(evidenceViewOf(m.wide, 'men', 'wide').tier).toBe(resolveEvidenceForGrade(m.wide, 'men', 'wide')!.tier);
    }
  });
});
