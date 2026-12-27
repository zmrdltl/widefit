import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth } from '../lib/grade';
import { crossEvidenceCounts, crossEvidenceNote, crossMentionNote, crossSourceNote, filterButtonLabel, modelAiBadgeText } from './cross-table';
import { evidenceLinkCounts, evidenceLinkStatusLabel, evidenceScopeNote } from '../../scripts/lib/page-meta.mjs';

const live = liveJson as unknown as Snapshot;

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

  it('첫 화면은 쉬운 말의 광고 문장 하나로 짧게 끝나고, 출처·검수 정보는 접힘 영역에만 둔다', () => {
    expect(hero).toContain('<mark>발볼 넓은 사이즈</mark>');
    expect(hero).toContain('신발만 골라 줘요');
    expect(hero).toContain('이 카드 한 장만 보여 주세요');
    expect(hero).not.toContain('AI 6곳');
    expect(hero).not.toContain('28개');
    expect(hero).not.toContain('width-key');
    expect(hero).not.toContain('여성');
  });
});

describe('crossSourceNote — 출처 접힘 영역의 선정 기준 문장', () => {
  it('2곳 이상 선정 기준과 전체 엔티티 150개 · 별칭 제외를 밝힌다', () => {
    const note = crossSourceNote(live);
    expect(live.stats?.minAiCount).toBe(2);
    expect(live.stats?.shoeEntityCount).toBe(150);
    expect(note).toContain('러닝화 질문 6개·답변 36편에서 AI 6곳 중 2곳 이상이 언급한 모델 28개를 골랐어요');
    expect(note).toContain('전체 엔티티 150개 · 별칭 제외');
    expect(note).toContain('발볼 넓은 사이즈 여부');
    expect(note).not.toContain('와이드 옵션');
    expect(note).not.toContain('물어보니');
  });
});

describe('모델 행 배지 — 분모 없는 쉬운 말', () => {
  it('5/6·4/6 대신 추천 5회·추천 4회로 쓴다', () => {
    const counts = live.models.map((m) => m.aiCount);
    expect(counts).toContain(5);
    expect(counts).toContain(4);
    expect(modelAiBadgeText(5)).toBe('추천 5회');
    expect(modelAiBadgeText(4)).toBe('추천 4회');
    for (const n of counts) {
      expect(modelAiBadgeText(n)).not.toContain('/');
      expect(modelAiBadgeText(n)).not.toContain('언급');
    }
  });

  it('정확한 n/6 언급 수는 출처 접힘 영역 문장에만 남긴다', () => {
    const note = crossMentionNote(live);
    expect(note).toContain('AI 6곳 중 모델별 언급 수');
    expect(note).toContain('선정 기준 2곳 이상');
    expect(note).toContain('아식스 노바블라스트5 5/6');
    expect(note).toContain('나이키 페가수스 41 4/6');
    for (const m of live.models) {
      expect(note).toContain(`${m.name} ${m.aiCount}/${m.aiTotal}`);
    }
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
  it('근거 등급별 모델 수가 5 · 7 · 1 · 10 · 5이고 5버킷 합이 28이다', () => {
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

  it('근거 접힘 문구가 다섯 등급을 나눠 세고 확인 못 함은 참고 링크라고 밝힌다', () => {
    const note = crossEvidenceNote(live);
    expect(note).toContain('제조사 공식 5개');
    expect(note).toContain('판매처 참고 7개');
    expect(note).toContain('과거 확인 1개');
    expect(note).toContain('확인 못 함 10개');
    expect(note).toContain('없음 5개');
    expect(note).toContain('검증 근거가 아니라 참고 링크');
  });

  it('모든 모델에 sourceUrl·checkedAt(2026-12-26)이 있고 미확인 모델은 verified=false다', () => {
    for (const m of live.models) {
      expect(typeof m.wide.sourceUrl).toBe('string');
      expect(m.wide.sourceUrl!.length).toBeGreaterThan(10);
      expect(m.wide.checkedAt).toBe('2026-12-26');
      if (m.wide.sourceKind === 'none') {
        expect(m.wide.verified).toBe(false);
        expect(m.wide.options.filter((o) => o.trim().length > 0)).toEqual([]);
      } else {
        expect(m.wide.verified).toBe(true);
      }
    }
  });
});

describe('근거 링크 상태·입증 범위 — 링크 하나가 모든 성별·폭 옵션을 입증하는 것처럼 보이지 않게 분리', () => {
  const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;

  it('링크 응답 상태: 정상 24 · 스토어 운영 종료 안내 1(본디 9) · 접근 차단(403) 2(아디다스) · 응답 시간 초과 1(레벨 v4)', () => {
    expect(evidenceLinkCounts(live)).toEqual({ normal: 24, closed: 1, blocked: 2, timeout: 1 });
    expect(bySlug('호카-본디-9').wide.linkStatus).toBe('closed');
    expect(evidenceLinkStatusLabel(bySlug('호카-본디-9').wide)).toBe('링크 상태: 스토어 운영 종료 안내');
    expect(bySlug('호카-본디-9').wide.note).toContain('현재 운영되고 있지 않습니다.');
    expect(bySlug('아디다스-아디오스-프로-4').wide.linkStatus).toBe('blocked');
    expect(evidenceLinkStatusLabel(bySlug('아디다스-아디오스-프로-4').wide)).toBe('링크 상태: 접근 차단(403)');
    expect(bySlug('adidas-adizero-evo-sl-2').wide.linkStatus).toBe('blocked');
    expect(evidenceLinkStatusLabel(bySlug('adidas-adizero-evo-sl-2').wide)).toBe('링크 상태: 접근 차단(403)');
    expect(bySlug('뉴발란스-퓨어셀-레벨-v4').wide.linkStatus).toBe('timeout');
    expect(evidenceLinkStatusLabel(bySlug('뉴발란스-퓨어셀-레벨-v4').wide)).toBe('링크 상태: 응답 시간 초과');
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
