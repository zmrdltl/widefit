import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'genrank-2026-12-20.raw.json');
const tmp = mkdtempSync(path.join(os.tmpdir(), 'hanchisu-fromraw-'));
// raw.json 은 대용량 원문이라 .gitignore 로 로컬 보관만 한다(공개 저장소에 없음).
// 파일이 있을 때만 재생성 회귀 테스트를 돌리고, 없으면 건너뛴다.
const hasRaw = existsSync(RAW);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe.skipIf(!hasRaw)('fetch-genrank.mjs --from-raw (API 호출 없음 · 로컬 raw 필요)', () => {
  it('저장된 raw 스냅샷에서 LIVE 스냅샷을 다시 만든다', () => {
    const res = spawnSync(process.execPath, ['scripts/fetch-genrank.mjs', '--from-raw', RAW, '--out', tmp], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, GENRANK_API_KEY: '' },
    });
    expect(res.status).toBe(0);
    const snapshotPath = path.join(tmp, 'genrank-2026-12-20.snapshot.json');
    const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
    expect(snapshot.meta.mode).toBe('LIVE');
    expect(snapshot.meta.mockLabel).toBeNull();
    expect(snapshot.meta.source).toBe('GenRank.com');
    expect(snapshot.meta.weekStart).toBe('2026-12-20');
    expect(snapshot.meta.methodologyVersion).toBe('7.2');
    expect(snapshot.questions.length).toBe(8);
    expect(snapshot.models.length).toBeGreaterThanOrEqual(20);
    expect(snapshot.stats.shoeQuestionCount).toBe(6);
    expect(snapshot.unspoken.length).toBe(6);

    // 스냅샷 파일에 키·인증 문자열이 없어야 한다
    const text = readFileSync(snapshotPath, 'utf8');
    expect(text).not.toMatch(/grk_[A-Za-z0-9]/);
    expect(text).not.toMatch(/Bearer\s/i);
  });
});

describe('fetch-genrank.mjs --probe (API 호출 없음)', () => {
  it('--probe 는 키가 없으면 실패하고 키 값을 출력하지 않는다', () => {
    const res = spawnSync(process.execPath, ['scripts/fetch-genrank.mjs', '--probe'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, GENRANK_API_KEY: '' },
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('GENRANK_API_KEY');
  });
});
