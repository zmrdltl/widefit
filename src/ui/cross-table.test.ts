import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth } from '../lib/grade';
import { crossEvidenceCounts, crossEvidenceNote, crossMentionNote, crossSourceNote, filterButtonLabel, modelAiBadgeText } from './cross-table';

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

describe('근거 링크 — 제조사 공식 16 / 판매처·리뷰 참고 4 / 미확인 8 분리', () => {
  it('출처 등급별 모델 수가 16 · 4 · 8 이다', () => {
    expect(crossEvidenceCounts(live)).toEqual({ manufacturer: 16, thirdParty: 4, none: 8 });
    expect(live.models.length).toBe(28);
  });

  it('출처 접힘 문구가 세 등급을 나눠 세고 미확인은 참고 링크라고 밝힌다', () => {
    const note = crossEvidenceNote(live);
    expect(note).toContain('제조사 공식 16개');
    expect(note).toContain('판매처·리뷰 참고 4개');
    expect(note).toContain('미확인 8개');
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
