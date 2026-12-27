import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth } from '../lib/grade';
import { crossSourceNote, filterButtonLabel } from './cross-table';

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
