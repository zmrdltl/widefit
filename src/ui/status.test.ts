import { describe, expect, it } from 'vitest';
import { classifyMetaCheck } from './status';

describe('classifyMetaCheck — 최신 측정 주 안내 파일 해석', () => {
  it('같은 주면 same', () => {
    expect(classifyMetaCheck('2026-52주', { edition: '2026-52주', weekLabel: '2026년 12월 20일 주' })).toEqual({ kind: 'same' });
  });

  it('더 새 주면 newer와 주 이름을 돌려준다', () => {
    expect(classifyMetaCheck('2026-52주', { edition: '2026-53주', weekLabel: '2026년 12월 27일 주' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026년 12월 27일 주',
    });
    // weekLabel이 없으면 edition을 그대로 쓴다
    expect(classifyMetaCheck('2026-52주', { edition: '2026-53주' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026-53주',
    });
  });

  it('모양이 틀리면 invalid', () => {
    expect(classifyMetaCheck('2026-52주', null)).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck('2026-52주', { edition: '' })).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck('2026-52주', 'x')).toEqual({ kind: 'invalid' });
  });
});
