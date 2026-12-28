import { describe, expect, it } from 'vitest';
import { classifyMetaCheck, connectionLineText, snapshotMetaUrl } from './status';

const current = { edition: '2026-52주', weekStart: '2026-12-20' };

describe('classifyMetaCheck — 최신 측정 주 안내 파일 해석(edition + weekStart)', () => {
  it('같은 주(edition·weekStart 모두 같음)면 same', () => {
    expect(classifyMetaCheck(current, { edition: '2026-52주', weekStart: '2026-12-20', weekLabel: '2026년 12월 20일 주' })).toEqual({
      kind: 'same',
    });
  });

  it('더 새 주면 newer와 주 이름을 돌려준다', () => {
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-12-27', weekLabel: '2026년 12월 27일 주' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026년 12월 27일 주',
    });
    // weekLabel이 없으면 edition을 그대로 쓴다
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-12-27' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026-53주',
    });
  });

  it('이전 주 응답은 새 주로 오표시하지 않고 older로 돌려준다', () => {
    expect(classifyMetaCheck(current, { edition: '2026-51주', weekStart: '2026-12-13', weekLabel: '2026년 12월 13일 주' })).toEqual({
      kind: 'older',
    });
  });

  it('같은 edition인데 날짜가 다르거나 순서가 반대면 conflict', () => {
    expect(classifyMetaCheck(current, { edition: '2026-52주', weekStart: '2026-12-27' })).toEqual({ kind: 'conflict' });
    expect(classifyMetaCheck(current, { edition: '2026-51주', weekStart: '2026-12-27' })).toEqual({ kind: 'conflict' });
  });

  it('모양이 틀리거나 날짜가 없거나 잘못된 날짜면 invalid', () => {
    expect(classifyMetaCheck(current, null)).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, 'x')).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, { edition: '' })).toEqual({ kind: 'invalid' });
    // weekStart 누락 — 구버전 안내 파일이어도 새 주로 추정하지 않는다
    expect(classifyMetaCheck(current, { edition: '2026-53주' })).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-02-30' })).toEqual({ kind: 'invalid' });
  });
});

describe('connectionLineText — 꼬리말 데이터 연결 상태 줄', () => {
  const meta = { edition: '2026-52주', weekLabel: '2026년 12월 20일 주', weekStart: '2026-12-20' };

  it('정상 연결이면 측정 주와 자동 안내 문구를 그대로 보여 준다', () => {
    expect(connectionLineText('ok', meta)).toBe('정상 연결 · 2026-52주 · 오프라인/지연 시 자동 안내');
  });

  it('지연·오프라인·확인 필요 상태를 구분해 적는다', () => {
    expect(connectionLineText('slow', meta)).toBe('응답 지연 확인 중 · 2026-52주 · 오프라인/지연 시 자동 안내');
    expect(connectionLineText('offline', meta)).toBe('오프라인 · 2026-52주 · 연결되면 자동으로 다시 확인해요');
    expect(connectionLineText('warn', meta)).toBe('연결 확인 필요 · 2026-52주 · 오프라인/지연 시 자동 안내');
    for (const kind of ['ok', 'slow', 'offline', 'warn'] as const) {
      expect(connectionLineText(kind, meta)).toContain('2026-52주');
      expect(connectionLineText(kind, meta)).not.toContain('습니다');
    }
  });
});

describe('snapshotMetaUrl — 하위 페이지에서도 루트의 안내 파일을 읽는다', () => {
  it('base 경로 기준 루트 주소를 만든다', () => {
    expect(snapshotMetaUrl('https://zmrdltl.github.io', '/widefit/')).toBe(
      'https://zmrdltl.github.io/widefit/snapshot-meta.json',
    );
    expect(snapshotMetaUrl('http://127.0.0.1:4173', '/widefit/')).toBe(
      'http://127.0.0.1:4173/widefit/snapshot-meta.json',
    );
    expect(snapshotMetaUrl('https://zmrdltl.github.io', './')).toBe('https://zmrdltl.github.io/snapshot-meta.json');
  });
});
