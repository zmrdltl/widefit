import snapshotJson from './snapshot.json';
import type { Snapshot } from './types';

/**
 * 화면이 읽는 단일 스냅샷.
 * - 지금 들어 있는 `snapshot.json`(mode: "LIVE")은 `scripts/fetch-genrank.mjs`가
 *   GenRank API v2에서 받아 만든 실제 응답 스냅샷이다 (측정 주는 meta.weekStart, API 키 없음).
 * - API 프로브 전 화면 확인용 샘플은 `snapshot.mock.json`(mode: "MOCK")으로 따로 보관한다.
 *   샘플로 되돌리려면 `cp src/data/snapshot.mock.json src/data/snapshot.json` 후 다시 빌드.
 */
export const snapshot = snapshotJson as unknown as Snapshot;

export function mockLabelOf(s: Snapshot): string | null {
  return s.meta.mode === 'MOCK' ? s.meta.mockLabel ?? '샘플 데이터 — API 프로브 대기' : null;
}
