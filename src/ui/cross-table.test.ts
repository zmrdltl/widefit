import { describe, expect, it } from 'vitest';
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

describe('crossSourceNote — 출처 접힘 영역의 선정 기준 문장', () => {
  it('2곳 이상 선정 기준과 전체 엔티티 150개 · 별칭 제외를 밝힌다', () => {
    const note = crossSourceNote(live);
    expect(live.stats?.minAiCount).toBe(2);
    expect(live.stats?.shoeEntityCount).toBe(150);
    expect(note).toContain('러닝화 질문 6개·답변 36편에서 AI 6곳 중 2곳 이상이 언급한 모델 28개를 골랐어요');
    expect(note).toContain('전체 엔티티 150개 · 별칭 제외');
    expect(note).not.toContain('물어보니');
  });
});
