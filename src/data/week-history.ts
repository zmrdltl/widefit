/**
 * `data/genrank-<주>.snapshot.json` 전체를 빌드에 모아 둔다.
 *
 * `import.meta.glob`이 빌드 시점에 `data/` 폴더의 주간 스냅샷을 모두 읽으므로,
 * 주간 자동 갱신이 새 주 파일(2027-01주·2027-02주 …)을 커밋하면 코드를 고치지 않아도
 * `pickWeekPair()`가 최신 2주를 자동으로 골라 비교해요.
 */
import type { Snapshot } from './types';

const modules = import.meta.glob('../../data/genrank-*.snapshot.json', { eager: true });

function unwrapModule(mod: unknown): unknown {
  if (mod && typeof mod === 'object' && 'default' in mod) {
    return (mod as { default: unknown }).default;
  }
  return mod;
}

export function dataSnapshotsOf(modules: Record<string, unknown>): Snapshot[] {
  const out: Snapshot[] = [];
  for (const mod of Object.values(modules)) {
    const raw = unwrapModule(mod);
    if (raw && typeof raw === 'object') out.push(raw as Snapshot);
  }
  return out;
}

/** 빌드에 포함된 주간 스냅샷 목록(파일 순서와 무관). */
export const dataSnapshots: Snapshot[] = dataSnapshotsOf(modules as unknown as Record<string, unknown>);
