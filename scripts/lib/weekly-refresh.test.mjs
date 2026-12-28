import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decideRefresh, isNewerWeek, latestSnapshotOf, listDataSnapshots } from '../weekly-refresh.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const workflow = readFileSync(path.join(ROOT, '.github', 'workflows', 'weekly-genrank-refresh.yml'), 'utf8');
const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');

const snap = (weekStart, edition = 'x') => ({ meta: { weekStart, edition } });

describe('weekly-refresh — 새 주일 때만 바꾸는 판정', () => {
  it('isNewerWeek: 더 뒤의 측정 주일 때만 true (같음·이전·형식 오류는 false)', () => {
    expect(isNewerWeek('2026-12-20', '2026-12-27')).toBe(true);
    expect(isNewerWeek('2026-12-20', '2027-01-03')).toBe(true);
    expect(isNewerWeek('2026-12-20', '2026-12-20')).toBe(false);
    expect(isNewerWeek('2026-12-27', '2026-12-20')).toBe(false);
    expect(isNewerWeek('2026-12-20', '')).toBe(false);
    expect(isNewerWeek('2026-12-20', '2026-02-30')).toBe(false);
    expect(isNewerWeek('2026-12-20', null)).toBe(false);
    expect(isNewerWeek('', '2026-12-27')).toBe(false);
  });

  it('decideRefresh: newer만 changed=true, same·older·무효는 바꾸지 않는다', () => {
    expect(decideRefresh(snap('2026-12-20'), snap('2026-12-27'))).toMatchObject({
      changed: true,
      reason: 'newer',
      currentWeek: '2026-12-20',
      candidateWeek: '2026-12-27',
    });
    expect(decideRefresh(snap('2026-12-20'), snap('2026-12-20'))).toMatchObject({ changed: false, reason: 'same' });
    expect(decideRefresh(snap('2027-01-03'), snap('2026-12-27'))).toMatchObject({ changed: false, reason: 'older' });
    expect(decideRefresh(snap('2026-12-20'), null)).toMatchObject({ changed: false, reason: 'candidate_invalid' });
    expect(decideRefresh(snap('2026-12-20'), { meta: {} })).toMatchObject({ changed: false, reason: 'candidate_invalid' });
  });

  it('latestSnapshotOf: meta.weekStart가 가장 늦은 스냅샷을 고르고 형식이 틀린 것은 건너뛴다', () => {
    expect(latestSnapshotOf([snap('2026-12-13'), snap('2026-12-27', '2026-53주'), snap('2026-12-20')])?.meta.weekStart).toBe(
      '2026-12-27',
    );
    expect(latestSnapshotOf([snap('nope'), null, {}])).toBeNull();
    expect(latestSnapshotOf([])).toBeNull();
  });

  it('data 폴더의 주간 스냅샷을 읽는다 (2026-12-20 · 모델 28개)', () => {
    const list = listDataSnapshots();
    const latest = latestSnapshotOf(list);
    expect(latest).not.toBeNull();
    expect(latest.meta.weekStart).toBe('2026-12-20');
    expect(latest.meta.edition).toBe('2026-52주');
    expect(latest.models.length).toBe(28);
  });

  it('지금 src/data/snapshot.json과 같은 주가 최신이면 바뀌지 않는다', () => {
    const current = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'snapshot.json'), 'utf8'));
    const candidate = latestSnapshotOf(listDataSnapshots());
    const d = decideRefresh(current, candidate);
    // data 폴더에 더 새 주 스냅샷을 넣지 않은 한 same이어야 한다
    expect(d.candidateWeek <= d.currentWeek).toBe(true);
    expect(d.changed).toBe(d.candidateWeek > d.currentWeek);
  });
});

describe('weekly-genrank-refresh.yml — 주간 자동 갱신 워크플로', () => {
  it('매주 월요일 09:00 KST(00:00 UTC) cron + workflow_dispatch(week 입력)로 열린다', () => {
    expect(workflow).toMatch(/name:\s*Weekly GenRank refresh/);
    expect(workflow).toMatch(/cron:\s*'0 0 \* \* 1'/);
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toContain('week:');
    expect(workflow).toContain('inputs.week');
  });

  it('scripts/weekly-refresh.mjs를 GenRank 키 시크릿으로 실행하고, 새 주일 때만 빌드·테스트·커밋·배포한다', () => {
    expect(workflow).toContain('node scripts/weekly-refresh.mjs');
    expect(workflow).toContain('secrets.GENRANK_API_KEY');
    expect(workflow).toContain('npm run build');
    expect(workflow).toContain('npm test');
    expect(workflow).toContain("steps.refresh.outputs.changed == 'true'");
    expect(workflow).toContain('git push origin HEAD:main');
    expect(workflow).toContain('gh workflow run deploy-pages.yml --ref main');
    expect(workflow).toContain('contents: write');
    expect(workflow).toContain('actions: write');
  });

  it('키가 없으면 건너뛰고(401 안내), 키·비밀값을 파일에 적지 않는다', () => {
    expect(workflow).toContain("steps.keycheck.outputs.has_key == 'true'");
    expect(workflow).toContain('건너뜀');
    expect(workflow.toLowerCase()).not.toContain('grk_');
    expect(workflow.toLowerCase()).not.toContain('meenseek');
    expect(workflow).not.toMatch(/습니다|입니다/);
  });

  it('README에 주간 자동 갱신 절이 있다', () => {
    expect(readme).toContain('주간 자동 갱신');
    expect(readme).toContain('.github/workflows/weekly-genrank-refresh.yml');
    expect(readme).toContain('GENRANK_API_KEY');
    expect(readme).toContain('npm run refresh:weekly');
    expect(readme).toContain('workflow_dispatch');
    expect(readme).toMatch(/09:00 KST|00:00 UTC/);
  });
});
