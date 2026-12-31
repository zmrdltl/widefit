#!/usr/bin/env node
/**
 * 한치수 — 주간 자동 갱신 오케스트레이터 (GitHub Actions `Weekly GenRank refresh`용)
 *
 * 하는 일
 *   1. 지금 화면 스냅샷(src/data/snapshot.json)의 측정 주를 읽는다.
 *   2. scripts/fetch-genrank.mjs로 GenRank API v2에서 최신 완료 주를 받아 data/genrank-<주>.snapshot.json을 만든다.
 *   3. 새 주(weekStart가 지금보다 뒤)일 때만 src/data/snapshot.json을 새 스냅샷으로 바꾼다.
 *      같은 주이거나 더 오래된 주면 아무것도 바꾸지 않는다(커밋·배포 없음).
 *   4. GitHub Actions 출력(GITHUB_OUTPUT)에 changed·weekStart·edition을 남긴다.
 *
 * 사용법
 *   GENRANK_API_KEY=<키> node scripts/weekly-refresh.mjs [--week YYYY-MM-DD]
 *
 * 주의
 *   - GENRANK_API_KEY는 환경변수에서만 읽고 어디에도 출력하지 않는다(공개 API는 키 없이 401이라 키가 필요하다).
 *   - 빌드·테스트·커밋·배포는 워크플로가 이어서 한다. 테스트가 실패하면 main에는 커밋하지 않는다.
 */
import { coversPreviousQuestions } from './lib/question-coverage.mjs';
import { answerStatus } from './lib/answer-fit.mjs';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT_PATH = path.join(ROOT, 'src', 'data', 'snapshot.json');
const DATA_DIR = path.join(ROOT, 'data');

function validWeekStart(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** GenRank 측정 주 시작일은 일요일이다 — 실제 달력 날짜이면서 일요일이어야 한다. */
export function isSundayWeekStart(value) {
  if (!validWeekStart(value)) return false;
  return new Date(`${value}T00:00:00Z`).getUTCDay() === 0;
}

/** --week 입력으로 받는 측정 주 시작일 — 실제 달력 날짜 + 일요일만 받는다. */
export function isValidWeekInput(value) {
  return isSundayWeekStart(value);
}

const EDITION_RE = /^(\d{4})-(\d{1,2})주$/;

/** edition 형식 `YYYY-NN주` — 연도는 weekStart의 연도와 같아야 한다(ISO 주차로 바꾸지 않는다). */
export function validEditionForWeek(edition, weekStart) {
  if (typeof edition !== 'string') return false;
  const m = EDITION_RE.exec(edition.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return false;
  if (!validWeekStart(weekStart)) return false;
  return year === Number(weekStart.slice(0, 4));
}

/** 후보 스냅샷의 최소 계약 — weekStart(일요일)·edition 형식·models/questions 배열. */
export function validateSnapshotMeta(snapshot) {
  const meta = snapshot?.meta ?? {};
  if (!isSundayWeekStart(meta.weekStart)) return { ok: false, reason: 'weekStart_invalid' };
  if (!validEditionForWeek(meta.edition, meta.weekStart)) return { ok: false, reason: 'edition_invalid' };
  if (!Array.isArray(snapshot.models) || snapshot.models.length === 0) return { ok: false, reason: 'models_empty' };
  if (!Array.isArray(snapshot.questions) || snapshot.questions.length === 0) return { ok: false, reason: 'questions_empty' };
  if (snapshot.meta.mode === 'LIVE' && (answerStatus(snapshot) !== 'ok' ||
      !snapshot.questions.some(q => q.role === 'wide') ||
      snapshot.questions.some(q => q.responsesTotal !== snapshot.panel.length))) {
    return { ok: false, reason: 'incomplete_answers' };
  }
  return { ok: true, reason: 'ok' };
}

/** --week로 요청한 주와 실제로 새로 받은 스냅샷의 측정 주가 같은가. 요청이 없으면 true. */
export function requestedWeekMatches(requestedWeek, candidateSnapshot) {
  if (!requestedWeek) return true;
  return candidateSnapshot?.meta?.weekStart === requestedWeek;
}

/** candidateWeekStart가 currentWeekStart보다 분명히 뒤의 측정 주인가. 같거나 오래됐거나 형식이 틀리면 false. */
export function isNewerWeek(currentWeekStart, candidateWeekStart) {
  if (!validWeekStart(currentWeekStart) || !validWeekStart(candidateWeekStart)) return false;
  return candidateWeekStart > currentWeekStart;
}

/** 스냅샷 배열에서 meta.weekStart가 가장 늦은 것 하나를 고른다(형식이 틀린 것은 건너뛴다). */
export function latestSnapshotOf(snapshots) {
  let best = null;
  for (const s of snapshots) {
    const week = s?.meta?.weekStart;
    if (!validWeekStart(week)) continue;
    if (!best || week > best.meta.weekStart) best = s;
  }
  return best;
}

/** 지금 스냅샷과 새 후보 스냅샷을 비교해 바꿀지 정한다. 후보는 weekStart(일요일)·edition·models·questions 계약을 통과해야 한다. */
export function decideRefresh(currentSnapshot, candidateSnapshot) {
  const currentWeek = currentSnapshot?.meta?.weekStart ?? null;
  const candidateWeek = candidateSnapshot?.meta?.weekStart ?? null;
  const contract = validateSnapshotMeta(candidateSnapshot);
  if (!contract.ok) {
    return { changed: false, reason: 'candidate_invalid', detail: contract.reason, currentWeek, candidateWeek };
  }
  if (!validWeekStart(currentWeek)) {
    return { changed: true, reason: 'no_current', currentWeek, candidateWeek };
  }
  if (isNewerWeek(currentWeek, candidateWeek)) {
    if (currentSnapshot?.meta?.mode === 'LIVE' && !coversPreviousQuestions(currentSnapshot, candidateSnapshot))
      return { changed: false, reason: 'candidate_invalid', detail: 'incomplete_questions', currentWeek, candidateWeek };
    return { changed: true, reason: 'newer', currentWeek, candidateWeek };
  }
  if (candidateWeek === currentWeek) {
    return { changed: false, reason: 'same', currentWeek, candidateWeek };
  }
  return { changed: false, reason: 'older', currentWeek, candidateWeek };
}

/** data 폴더의 data/genrank-<주>.snapshot.json 들을 읽는다(raw 원문은 읽지 않는다). */
export function listDataSnapshots(dir = DATA_DIR) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (!name.startsWith('genrank-') || !name.endsWith('.snapshot.json')) continue;
    try {
      out.push(JSON.parse(readFileSync(path.join(dir, name), 'utf8')));
    } catch {
      /* 깨진 파일은 건너뛴다 */
    }
  }
  return out;
}

/**
 * fetch-genrank가 실제로 새로 쓴 스냅샷 파일 하나만 읽어 그 파일에 요청 주차 검증을 직접 묶는다.
 * data 폴더 전체를 다시 훑어 가장 새 스냅샷을 고르지 않는다 — 이전에 남은 다른 주 파일이 섞일 수 있다.
 */
export function readFetchedSnapshot(snapshotPath, options = {}) {
  const dataDir = path.resolve(options.dataDir ?? DATA_DIR);
  const requestedWeek = options.requestedWeek ?? null;
  if (typeof snapshotPath !== 'string' || snapshotPath.trim().length === 0) {
    return { ok: false, reason: 'snapshot_path_missing' };
  }
  const resolved = path.resolve(snapshotPath);
  if (!resolved.startsWith(`${dataDir}${path.sep}`)) {
    return { ok: false, reason: 'snapshot_path_outside_data', path: resolved };
  }
  if (!/^genrank-\d{4}-\d{2}-\d{2}\.snapshot\.json$/.test(path.basename(resolved))) {
    return { ok: false, reason: 'snapshot_name_invalid', path: resolved };
  }
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(resolved, 'utf8'));
  } catch {
    return { ok: false, reason: 'snapshot_unreadable', path: resolved };
  }
  const contract = validateSnapshotMeta(snapshot);
  if (!contract.ok) {
    return { ok: false, reason: 'candidate_invalid', detail: contract.reason, path: resolved, snapshot };
  }
  if (requestedWeek && snapshot.meta.weekStart !== requestedWeek) {
    return {
      ok: false,
      reason: 'requested_week_mismatch',
      requestedWeek,
      weekStart: snapshot.meta.weekStart ?? '',
      edition: snapshot.meta.edition ?? '',
      path: resolved,
      snapshot,
    };
  }
  return { ok: true, reason: 'ok', path: resolved, snapshot };
}

/** CLI 인자 해석 — 값 없는 --week·--week=·알 수 없는 인자는 바로 오류(종료 코드 2)로 돌려준다. */
export function parseArgs(argv) {
  const args = { week: null, help: false, error: null };
  const missingWeek = '--week 값이 비어 있어요. 예) --week 2026-12-27';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--week') {
      const value = argv[i + 1];
      if (typeof value !== 'string' || value.trim().length === 0 || value.startsWith('-')) {
        return { ...args, error: missingWeek };
      }
      args.week = value;
      i += 1;
    } else if (a === '--week=') {
      return { ...args, error: missingWeek };
    } else if (a.startsWith('--week=')) {
      const value = a.slice('--week='.length);
      if (value.trim().length === 0) return { ...args, error: missingWeek };
      args.week = value;
    } else if (a === '--help' || a === '-h') {
      args.help = true;
    } else {
      return { ...args, error: `알 수 없는 인자: ${a}` };
    }
  }
  return args;
}

function writeGithubOutput(pairs) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  const body = Object.entries(pairs)
    .map(([k, v]) => `${k}=${String(v ?? '').replace(/[\r\n]+/g, ' ')}`)
    .join('\n');
  appendFileSync(file, `${body}\n`, 'utf8');
}

function writeStepSummary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${markdown}\n`, 'utf8');
  console.log(markdown);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) {
    console.error(args.error);
    process.exitCode = 2;
    return;
  }
  if (args.help) {
    console.log('GENRANK_API_KEY=<키> node scripts/weekly-refresh.mjs [--week YYYY-MM-DD]');
    return;
  }
  if (args.week !== null && !isValidWeekInput(args.week)) {
    console.error(`--week 값은 일요일 날짜(YYYY-MM-DD, 실제 달력)여야 해요: ${args.week}`);
    process.exitCode = 2;
    return;
  }
  const apiKey = process.env.GENRANK_API_KEY;
  if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    console.error(
      'GENRANK_API_KEY 환경변수가 없어요. GitHub Actions에서는 Settings → Secrets and variables → Actions에 GENRANK_API_KEY 시크릿을 등록해 주세요(공개 GenRank API는 키 없이 401이에요).',
    );
    process.exitCode = 1;
    return;
  }

  const current = JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8'));
  // 검증하지 않은 수집 결과가 지난 주 파일이나 현재 화면을 덮어쓰지 않도록 분리한다.
  const tempDir = mkdtempSync(path.join(tmpdir(), 'widefit-weekly-'));
  let loaded;
  try {
    const reportFile = path.join(tempDir, 'fetched-snapshot-path.txt');
    const fetchArgs = [path.join(ROOT, 'scripts', 'fetch-genrank.mjs'), '--out', tempDir];
    if (args.week) fetchArgs.push('--week', args.week);
    const fetched = spawnSync(process.execPath, fetchArgs, {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, GENRANK_SNAPSHOT_PATH_FILE: reportFile, GENRANK_CURRENT_WEEK: current.meta.weekStart },
    });
    if (fetched.status !== 0) {
      writeGithubOutput({ changed: 'false', reason: 'fetch_failed' });
      process.exitCode = fetched.status ?? 1;
      return;
    }
    const report = existsSync(reportFile) ? readFileSync(reportFile, 'utf8').trim() : null;
    if (report === 'same') {
      writeGithubOutput({ changed: 'false', reason: 'same', weekStart: current.meta.weekStart });
      writeStepSummary(`캐시 유지 · ${current.meta.weekStart} · 같은 주라 질문과 답변을 다시 받지 않았어요.`);
      return;
    }
    loaded = readFetchedSnapshot(report, { dataDir: tempDir, requestedWeek: args.week });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
  if (!loaded.ok) {
    writeGithubOutput({
      changed: 'false',
      reason: loaded.reason,
      requestedWeek: args.week ?? '',
      weekStart: loaded.snapshot?.meta?.weekStart ?? '',
      edition: loaded.snapshot?.meta?.edition ?? '',
      detail: loaded.detail ?? '',
    });
    if (loaded.reason === 'requested_week_mismatch') {
      writeStepSummary(
        `## 주간 GenRank 갱신 — 요청 주차 불일치로 중단\n- 요청한 주: ${args.week}\n- 실제로 받은 스냅샷 주: ${loaded.weekStart || '—'}\n- 새로 받은 스냅샷 파일의 측정 주가 요청 주와 달라 스냅샷을 바꾸지 않았어요.`,
      );
    } else {
      writeStepSummary(
        `## 주간 GenRank 갱신 — 새 스냅샷 확인 실패\n- 원인: ${loaded.reason}${loaded.detail ? ` (${loaded.detail})` : ''}\n- 새로 받은 스냅샷 파일을 확인할 수 없어 스냅샷을 바꾸지 않았어요.`,
      );
    }
    process.exitCode = 1;
    return;
  }

  const candidate = loaded.snapshot;
  const decision = decideRefresh(current, candidate);
  if (!candidate.meta.questionCoverage || decision.reason === 'candidate_invalid') {
    writeGithubOutput({ changed: 'false', reason: 'candidate_invalid', detail: decision.detail ?? 'coverage_missing' });
    writeStepSummary('질문 목록이나 수집 근거가 불완전해 기존 스냅샷을 유지했어요.');
    process.exitCode = 1;
    return;
  }
  if (!decision.changed) {
    writeGithubOutput({
      changed: 'false',
      reason: decision.reason,
      detail: decision.detail ?? '',
      weekStart: decision.candidateWeek ?? '',
      edition: candidate?.meta?.edition ?? '',
    });
    writeStepSummary(
      `## 주간 GenRank 갱신 — 바뀐 것 없음\n- 지금 스냅샷: ${current.meta.edition} (${current.meta.weekStart})\n- 최신 완료 주: ${candidate?.meta?.edition ?? '—'} (${candidate?.meta?.weekStart ?? '—'})\n- 판정: ${decision.reason}${decision.detail ? ` (${decision.detail})` : ''} — 커밋·배포하지 않아요.`,
    );
    return;
  }

  const bytes = `${JSON.stringify(candidate, null, 2)}\n`;
  writeFileSync(path.join(DATA_DIR, `genrank-${candidate.meta.weekStart}.snapshot.json`), bytes, 'utf8');
  writeFileSync(SNAPSHOT_PATH, bytes, 'utf8');
  writeGithubOutput({
    changed: 'true',
    reason: decision.reason,
    weekStart: candidate.meta.weekStart,
    edition: candidate.meta.edition,
    prevWeekStart: current.meta.weekStart,
    prevEdition: current.meta.edition,
  });
  writeStepSummary(
    `## 주간 GenRank 갱신 — 새 주 반영\n- ${current.meta.edition} (${current.meta.weekStart}) → **${candidate.meta.edition} (${candidate.meta.weekStart})**\n- 모델 ${candidate.models?.length ?? 0}개 · 질문 ${candidate.questions?.length ?? 0}개\n- 이어서 테스트 → 빌드 → 커밋 → Pages 배포를 진행해요.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
