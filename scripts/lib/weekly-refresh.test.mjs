import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  decideRefresh,
  isNewerWeek,
  isSundayWeekStart,
  isValidWeekInput,
  latestSnapshotOf,
  listDataSnapshots,
  parseArgs,
  readFetchedSnapshot,
  requestedWeekMatches,
  validEditionForWeek,
  validateSnapshotMeta,
} from '../weekly-refresh.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const workflow = readFileSync(path.join(ROOT, '.github', 'workflows', 'weekly-genrank-refresh.yml'), 'utf8');
const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const live = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'snapshot.json'), 'utf8'));

const editionByWeek = {
  '2026-12-13': '2026-51주',
  '2026-12-20': '2026-52주',
  '2026-12-27': '2026-53주',
  '2027-01-03': '2027-01주',
};
/** 최소 계약(일요일 weekStart · edition YYYY-NN주 · models/questions 비어 있지 않음)을 갖춘 테스트용 스냅샷. */
const snap = (weekStart, edition = editionByWeek[weekStart] ?? '2026-52주') => ({
  meta: { weekStart, edition },
  models: [{ id: 'm' }],
  questions: [{ id: 'q' }],
});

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

  it('--week 입력은 실제 달력 날짜이면서 일요일만 받는다 (Monday·잘못된 날짜 거부)', () => {
    expect(isSundayWeekStart('2026-12-20')).toBe(true);
    expect(isSundayWeekStart('2026-12-27')).toBe(true);
    expect(isSundayWeekStart('2027-01-03')).toBe(true);
    expect(isSundayWeekStart('2026-12-21')).toBe(false); // 월요일
    expect(isSundayWeekStart('2026-12-19')).toBe(false); // 토요일
    expect(isSundayWeekStart('2026-02-30')).toBe(false);
    expect(isSundayWeekStart('2026-12-20T00:00:00Z')).toBe(false);
    expect(isSundayWeekStart('')).toBe(false);
    expect(isSundayWeekStart(null)).toBe(false);
    expect(isValidWeekInput('2026-12-27')).toBe(true);
    expect(isValidWeekInput('2026-12-21')).toBe(false);
  });

  it('edition(YYYY-NN주)은 연도가 weekStart와 같아야 한다 (ISO 주차 변환 금지)', () => {
    expect(validEditionForWeek('2026-52주', '2026-12-20')).toBe(true);
    expect(validEditionForWeek('2026-53주', '2026-12-27')).toBe(true);
    expect(validEditionForWeek('2027-01주', '2027-01-03')).toBe(true);
    expect(validEditionForWeek('2026-52주', '2027-01-03')).toBe(false);
    expect(validEditionForWeek('2027-01주', '2026-12-27')).toBe(false);
    expect(validEditionForWeek('x', '2026-12-20')).toBe(false);
    expect(validEditionForWeek('2026-54주', '2026-12-20')).toBe(false);
    expect(validEditionForWeek('2026-0주', '2026-12-20')).toBe(false);
    expect(validEditionForWeek(null, '2026-12-20')).toBe(false);
  });

  it('validateSnapshotMeta: weekStart(일요일)·edition·models·questions 계약을 검사한다', () => {
    expect(validateSnapshotMeta(snap('2026-12-27'))).toEqual({ ok: true, reason: 'ok' });
    expect(validateSnapshotMeta(snap('2026-12-21'))).toEqual({ ok: false, reason: 'weekStart_invalid' });
    expect(validateSnapshotMeta({ meta: { weekStart: '2026-12-27', edition: 'x' }, models: [1], questions: [1] })).toEqual({
      ok: false,
      reason: 'edition_invalid',
    });
    expect(validateSnapshotMeta({ meta: { weekStart: '2026-12-27', edition: '2026-53주' }, models: [], questions: [1] })).toEqual({
      ok: false,
      reason: 'models_empty',
    });
    expect(validateSnapshotMeta({ meta: { weekStart: '2026-12-27', edition: '2026-53주' }, models: [1], questions: [] })).toEqual({
      ok: false,
      reason: 'questions_empty',
    });
  });

  it('decideRefresh: newer만 changed=true, same·older·무효(형식·월요일·빈 배열)는 바꾸지 않는다', () => {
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
    // 후보가 월요일·잘못된 edition·빈 모델 목록이면 새 주처럼 보여도 거부한다
    expect(decideRefresh(snap('2026-12-20'), snap('2026-12-21'))).toMatchObject({ changed: false, reason: 'candidate_invalid' });
    expect(decideRefresh(snap('2026-12-20'), snap('2026-12-27', 'x'))).toMatchObject({ changed: false, reason: 'candidate_invalid' });
    expect(decideRefresh(snap('2026-12-20'), { meta: { weekStart: '2026-12-27', edition: '2026-53주' }, models: [], questions: [] })).toMatchObject({
      changed: false,
      reason: 'candidate_invalid',
    });
  });

  it('requestedWeekMatches: --week로 요청한 주와 실제로 새로 받은 스냅샷의 주가 같아야 한다', () => {
    expect(requestedWeekMatches('2026-12-27', snap('2026-12-27'))).toBe(true);
    expect(requestedWeekMatches('2026-12-27', snap('2026-12-20'))).toBe(false);
    expect(requestedWeekMatches('2026-12-27', null)).toBe(false);
    expect(requestedWeekMatches(null, snap('2026-12-27'))).toBe(true);
    expect(requestedWeekMatches('', snap('2026-12-20'))).toBe(true);
  });

  it('latestSnapshotOf: meta.weekStart가 가장 늦은 스냅샷을 고르고 형식이 틀린 것은 건너뛴다', () => {
    expect(latestSnapshotOf([snap('2026-12-13'), snap('2026-12-27', '2026-53주'), snap('2026-12-20')])?.meta.weekStart).toBe(
      '2026-12-27',
    );
    expect(latestSnapshotOf([snap('nope'), null, {}])).toBeNull();
    expect(latestSnapshotOf([])).toBeNull();
  });

  it('data 폴더의 주간 스냅샷 중 가장 새 것이 지금 src/data/snapshot.json과 같은 주다 (특정 주 수치에 고정하지 않는다)', () => {
    const list = listDataSnapshots();
    const latest = latestSnapshotOf(list);
    expect(latest).not.toBeNull();
    expect(latest.meta.weekStart).toBe(live.meta.weekStart);
    expect(latest.meta.edition).toBe(live.meta.edition);
    expect(latest.models.length).toBe(live.models.length);
    expect(latest.questions.length).toBe(live.questions.length);
  });

  it('지금 스냅샷과 같은 주가 최신이면 바뀌지 않는다', () => {
    const candidate = latestSnapshotOf(listDataSnapshots());
    const d = decideRefresh(live, candidate);
    expect(d.candidateWeek <= d.currentWeek).toBe(true);
    expect(d.changed).toBe(d.candidateWeek > d.currentWeek);
  });

  it('--week가 일요일이 아니면 API를 부르기 전에 종료 코드 2로 거부한다', () => {
    const res = spawnSync(process.execPath, ['scripts/weekly-refresh.mjs', '--week', '2026-12-21'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, GENRANK_API_KEY: '' },
    });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain('일요일');
  });

  it('--week가 일요일이면 키 없음 안내로 종료 코드 1 (키 값은 출력하지 않는다)', () => {
    const res = spawnSync(process.execPath, ['scripts/weekly-refresh.mjs', '--week', '2026-12-27'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, GENRANK_API_KEY: '' },
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('GENRANK_API_KEY');
  });

  it('parseArgs: 값 없는 --week · --week= · 알 수 없는 인자는 오류로 표시하고, 정상 일요일·help만 통과한다', () => {
    expect(parseArgs(['--week', '2026-12-27'])).toEqual({ week: '2026-12-27', help: false, error: null });
    expect(parseArgs(['--week=2026-12-27'])).toEqual({ week: '2026-12-27', help: false, error: null });
    expect(parseArgs(['--help'])).toEqual({ week: null, help: true, error: null });
    for (const argv of [['--week'], ['--week='], ['--week', ''], ['--week', '--help'], ['--bogus'], ['--week', '2026-12-27', '--bogus']]) {
      const parsed = parseArgs(argv);
      expect(parsed.error, JSON.stringify(argv)).toBeTruthy();
    }
  });

  it('값 없는 --week · --week= · 알 수 없는 인자는 API 호출과 파일 쓰기 전에 종료 코드 2로 즉시 끝난다', () => {
    for (const argv of [['--week'], ['--week='], ['--week', '--help'], ['--unknown']]) {
      const res = spawnSync(process.execPath, ['scripts/weekly-refresh.mjs', ...argv], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, GENRANK_API_KEY: '' },
      });
      expect(res.status, JSON.stringify(argv)).toBe(2);
      expect(res.stderr.length, JSON.stringify(argv)).toBeGreaterThan(0);
      // 키 없음 안내(종료 코드 1)까지 가지 않았다 — 키 확인보다 먼저 끝났다
      expect(res.stderr, JSON.stringify(argv)).not.toContain('GENRANK_API_KEY');
    }
  });

  it('readFetchedSnapshot: 새로 받은 정확한 스냅샷 파일 하나에만 요청 주차 검증을 묶는다 (폴더 전체를 훑지 않는다)', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'widefit-fetched-'));
    try {
      const fetched = path.join(dir, 'genrank-2026-12-27.snapshot.json');
      const otherNewer = path.join(dir, 'genrank-2027-01-03.snapshot.json');
      writeFileSync(fetched, JSON.stringify(snap('2026-12-27')), 'utf8');
      writeFileSync(otherNewer, JSON.stringify(snap('2027-01-03')), 'utf8');

      // 폴더에 더 새 스냅샷이 있어도, 새로 받은 파일(12-27)만 본다
      const ok = readFetchedSnapshot(fetched, { dataDir: dir, requestedWeek: '2026-12-27' });
      expect(ok.ok).toBe(true);
      expect(ok.snapshot.meta.weekStart).toBe('2026-12-27');
      expect(ok.snapshot.meta.weekStart).not.toBe('2027-01-03');

      // 요청 주차(12-20)와 새로 받은 파일의 측정 주(12-27)가 다르면 실패 — 다른 파일의 주차로 대신 통과시키지 않는다
      const mismatch = readFetchedSnapshot(fetched, { dataDir: dir, requestedWeek: '2026-12-20' });
      expect(mismatch.ok).toBe(false);
      expect(mismatch.reason).toBe('requested_week_mismatch');
      expect(mismatch.weekStart).toBe('2026-12-27');

      // 경로 없음·데이터 폴더 밖·이름 이상·읽기 실패·계약 위반
      expect(readFetchedSnapshot(null, { dataDir: dir }).reason).toBe('snapshot_path_missing');
      expect(readFetchedSnapshot('/tmp/genrank-2026-12-27.snapshot.json', { dataDir: dir }).reason).toBe('snapshot_path_outside_data');
      const wrongName = path.join(dir, 'other.json');
      writeFileSync(wrongName, '{}', 'utf8');
      expect(readFetchedSnapshot(wrongName, { dataDir: dir }).reason).toBe('snapshot_name_invalid');
      const broken = path.join(dir, 'genrank-2026-12-20.snapshot.json');
      writeFileSync(broken, '{not json', 'utf8');
      expect(readFetchedSnapshot(broken, { dataDir: dir }).reason).toBe('snapshot_unreadable');
      const invalid = path.join(dir, 'genrank-2026-12-21.snapshot.json');
      writeFileSync(invalid, JSON.stringify({ meta: { weekStart: '2026-12-21', edition: '2026-52주' }, models: [1], questions: [1] }), 'utf8');
      expect(readFetchedSnapshot(invalid, { dataDir: dir }).reason).toBe('candidate_invalid');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
    // 새 주 index.html 메타도 함께 커밋 대상에 넣는다 (prebuild가 스냅샷 수치로 맞춘다)
    expect(workflow).toContain('index.html');
  });

  it('새 주의 주소별 공유 그림을 빌드 전에 갱신하고 매핑과 함께 커밋한다', () => {
    const step = workflow.split('      - name: ').find(chunk => chunk.includes('npm run og:pages'));
    expect(step).toContain("if: steps.refresh.outputs.changed == 'true'");
    expect(step).toContain('npm run og\n');
    expect(workflow.indexOf('npm run og:pages')).toBeLessThan(workflow.indexOf('npm run build'));
    expect(workflow).toContain('git add public/og-image.png public/og/*.png scripts/og-manifest.json scripts/page-og-manifest.json');
  });

  it('main 브랜치(github.ref == refs/heads/main)일 때만 HEAD:main push를 허용한다', () => {
    // 커밋·푸시 단계 if에 main 브랜치 조건이 있다
    expect(workflow).toContain("steps.refresh.outputs.changed == 'true' && github.ref == 'refs/heads/main'");
    // 비-main 브랜치 dispatch에서는 안내만 남기고 푸시하지 않는다
    expect(workflow).toContain("github.ref != 'refs/heads/main'");
    expect(workflow).toContain('main 브랜치가 아니면 푸시하지 않음');
    expect(workflow).toContain('if [ "${GITHUB_REF}" != "refs/heads/main" ]; then');
    expect(workflow).toContain('pushed=false');
    // 배포 워크플로 실행도 main·pushed일 때만이다
    expect(workflow).toContain(
      "steps.refresh.outputs.changed == 'true' && github.ref == 'refs/heads/main' && steps.commit.outputs.pushed == 'true'",
    );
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
