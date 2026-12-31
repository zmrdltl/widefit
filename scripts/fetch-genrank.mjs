#!/usr/bin/env node
/**
 * 한치수 — GenRank API v2 빌드타임 수집 스크립트
 *
 * 사용법
 *   GENRANK_API_KEY=grk_... node scripts/fetch-genrank.mjs --probe
 *       → /runs 한 번만 호출해 키·최신 주·한도 헤더 확인 (1회 요청)
 *   GENRANK_API_KEY=grk_... node scripts/fetch-genrank.mjs
 *       → 러닝화 카테고리 질문 7개 + 발볼 질문 1개의 결과(답 원문·엔티티·인용)를
 *         data/genrank-{week}.raw.json 으로 저장하고, 화면용 스냅샷
 *         data/genrank-{week}.snapshot.json 을 만든다.
 *   node scripts/fetch-genrank.mjs --from-raw data/genrank-2026-12-20.raw.json
 *       → API를 다시 부르지 않고 저장된 raw 스냅샷에서 화면용 스냅샷만 재생성 (와이드 옵션 표 갱신 등)
 *   옵션: --week YYYY-MM-DD  특정 주 지정 (기본: /runs에서 찾은 최신 completed 주)
 *         --out DIR          출력 폴더 (기본: ./data)
 *
 * 안전장치
 *   - 키는 환경변수 GENRANK_API_KEY 에서만 읽고 어디에도 출력·저장하지 않는다.
 *   - RateLimiter: KST 일요일은 분 10/일 100, 평일은 분 30/일 1,000(개발 트랙 기본값),
 *     서버 헤더(X-RateLimit-*, X-Quota-*)가 오면 그 값을 우선한다.
 *   - 429 RATE_LIMITED·5xx는 Retry-After/지수 백오프로 재시도, 429 QUOTA_EXCEEDED는 즉시 중단.
 *   - 각 응답은 "출처: GenRank.com" 표기를 meta에 남긴다.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ATTRIBUTION,
  GENRANK_BASE_URL,
  GenRankApiError,
  createGenRankClient,
} from './lib/genrank-client.mjs';
import { readQuestionPage } from './lib/question-coverage.mjs';
import { limitsFor } from './lib/rate-limit.mjs';
import { adaptToSnapshot, weekLabelFromStart } from './lib/adapt.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const RUNNING_CATEGORY_KEY = 'products-sports-running';
const RUNNING_CATEGORY_NAME = '러닝화 및 러닝 장비';
const KNOWN_WIDE_SLUG = 'fashion-shoes-best-wide-feet';

/** 주간 갱신 스크립트가 새로 쓴 스냅샷 파일 경로 하나만 받을 수 있게 경로 파일에 적는다(선택). */
async function reportSnapshotPath(snapshotPath) {
  const pathFile = process.env.GENRANK_SNAPSHOT_PATH_FILE;
  if (typeof pathFile === 'string' && pathFile.trim().length > 0) {
    await writeFile(pathFile, snapshotPath, 'utf8');
  }
}

function printHelp() {
  console.log(`한치수 GenRank 수집 스크립트

  GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs --probe
  GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs [--week YYYY-MM-DD] [--out data]
  node scripts/fetch-genrank.mjs --from-raw data/genrank-YYYY-MM-DD.raw.json

  --probe      /runs 만 호출해 키·최신 측정 주·남은 한도 확인
  --week       특정 주(일요일 날짜) 지정. 기본: /runs 의 최신 completed 주
  --out        출력 폴더 (기본 data)
  --from-raw   저장된 raw JSON에서 스냅샷만 다시 생성(API 호출 없음)
`);
}

function parseArgs(argv) {
  const args = { probe: false, week: null, out: 'data', help: false, fromRaw: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--probe') args.probe = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--week') args.week = argv[++i] ?? null;
    else if (a === '--out') args.out = argv[++i] ?? 'data';
    else if (a === '--from-raw') args.fromRaw = argv[++i] ?? null;
    else if (a.startsWith('--week=')) args.week = a.slice('--week='.length);
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a.startsWith('--from-raw=')) args.fromRaw = a.slice('--from-raw='.length);
    else {
      console.error(`알 수 없는 인자: ${a}`);
      process.exitCode = 2;
    }
  }
  return args;
}

function pickKoRuns(runsResponse) {
  const runs = Array.isArray(runsResponse?.runs) ? runsResponse.runs : [];
  return runs
    .filter((r) => r && (r.language === 'ko' || r.language === null || r.language === undefined))
    .filter((r) => (r.scope ?? 'national') === 'national')
    .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
}

function printProbe({ koRuns, headers }) {
  console.log('\n— 프로브 결과 (/runs?language=ko&weeks=4) —');
  console.log('· 키: 환경변수 GENRANK_API_KEY 에서 읽음 (값은 출력하지 않음)');
  if (koRuns.length === 0) {
    console.log('· runs: 반환된 한국어 national run 없음');
  } else {
    for (const r of koRuns.slice(0, 4)) {
      console.log(
        `· 주 ${r.week_start} (${weekLabelFromStart(r.week_start)}) — status ${r.status}, 질문 ${r.questions_completed ?? '?'}/${r.questions_total ?? '?'}, 완료 ${r.completed_at ?? '—'}`,
      );
    }
    const latestCompleted = koRuns.find((r) => r.status === 'completed');
    console.log(
      latestCompleted
        ? `· 수집 기준 주(최신 completed): ${latestCompleted.week_start}`
        : '· completed 주 없음 — 잠시 후 다시 프로브',
    );
  }
  if (headers) {
    console.log(
      `· 한도 헤더: X-RateLimit-Limit=${headers.rateLimit ?? '—'} (남음 ${headers.rateRemaining ?? '—'}), X-Quota-Limit=${headers.quotaLimit ?? '—'} (남음 ${headers.quotaRemaining ?? '—'}), X-Quota-Month=${headers.monthLimit ?? '—'} (남음 ${headers.monthRemaining ?? '—'})`,
    );
  }
  console.log('· 다음 단계: GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs  (전체 수집)');
}

/**
 * 발볼 질문 찾기: /categories?q=신발 → 후보 카테고리들의 질문 목록에서
 * slug 'fashion-shoes-best-wide-feet' 또는 텍스트에 '발볼'이 있는 질문을 찾는다.
 */
async function findWideQuestion(client, log) {
  let catRes;
  try {
    catRes = await client.get('/categories', { language: 'ko', q: '신발', limit: 50 });
  } catch (err) {
    log(`  · /categories?q=신발 실패: ${err.message}`);
    return null;
  }
  const cats = Array.isArray(catRes?.categories) ? catRes.categories : [];
  if (cats.length === 0) return null;

  const rank = (c) => {
    const kind = c.match?.kind;
    const k = kind === 'exact' ? 0 : kind === 'name' ? 1 : 2;
    const nameHit = /신발|스니커즈/.test(`${c.name_ko ?? ''} ${c.name ?? ''}`) ? 0 : 1;
    return k * 10 + nameHit;
  };
  const ordered = [...cats].sort((a, b) => rank(a) - rank(b)).slice(0, 5);

  for (const c of ordered) {
    let qRes;
    try {
      qRes = await client.get(`/categories/${encodeURIComponent(c.key)}/questions`, {
        language: 'ko',
        limit: 200,
      });
    } catch (err) {
      log(`  · /categories/${c.key}/questions 실패: ${err.message}`);
      continue;
    }
    if (Array.isArray(qRes?.questions) && qRes.questions.length === 0) continue;
    const { active: list } = readQuestionPage(qRes);
    const hit =
      list.find((q) => q.slug === KNOWN_WIDE_SLUG && q.status !== 'retired') ??
      list.find((q) => q.status !== 'retired' && /발볼/.test(String(q.text ?? '')));
    if (hit) {
      return {
        slug: hit.slug,
        text: hit.text,
        categoryKey: c.key,
        categoryName: c.name_ko ?? c.name ?? '신발 및 스니커즈',
      };
    }
  }
  return null;
}

async function loadWideOptions(outDir) {
  // 제조사·판매 페이지에서 확인한 공식 와이드 옵션 정리표(선택).
  // 없으면 모든 모델이 '확인 못 함'으로 표시된다. 형식: data/wide-options.example.json 참고.
  const candidates = [
    path.join(outDir, 'wide-options.json'),
    path.join(PROJECT_ROOT, 'data', 'wide-options.json'),
  ];
  for (const file of candidates) {
    try {
      const text = await readFile(file, 'utf8');
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') return parsed.models ?? parsed;
    } catch {
      /* 파일 없음 — 계속 */
    }
  }
  return {};
}

/** raw 스냅샷 구조에서 화면용 스냅샷을 만든다 (API 호출 없음). */
async function buildSnapshotFromRaw(raw, outDir) {
  const weekStart = raw?.meta?.weekStart;
  if (!weekStart) throw new Error('raw 스냅샷에 meta.weekStart 가 없습니다.');
  const runningQuestions = raw?.categories?.running?.questions ?? raw?.categories?.questions ?? [];
  const wideQuestion = raw?.categories?.wide ?? null;
  const resultsBySlug = {};
  for (const q of raw.questions ?? []) {
    if (q && q.slug && q.results) resultsBySlug[q.slug] = q.results;
  }
  let methodologyVersion = raw?.meta?.methodologyVersion;
  if (!methodologyVersion || methodologyVersion === 'v?') {
    for (const r of Object.values(resultsBySlug)) {
      if (typeof r?.methodology_version === 'string') {
        methodologyVersion = r.methodology_version;
        break;
      }
      if (typeof r?.meta?.methodology_version === 'string') {
        methodologyVersion = r.meta.methodology_version;
        break;
      }
    }
  }
  const wideOptions = await loadWideOptions(outDir);
  const result = adaptToSnapshot({
    weekStart,
    fetchedAt: raw?.meta?.fetchedAt ?? new Date().toISOString(),
    methodologyVersion: methodologyVersion ?? 'v?',
    runningCategoryKey: raw?.categories?.running?.key ?? RUNNING_CATEGORY_KEY,
    runningQuestions,
    wideQuestion,
    resultsBySlug,
    wideOptions,
  });
  if (raw.meta.questionCoverage) result.meta.questionCoverage = raw.meta.questionCoverage;
  return result;
}

function printSummary(snapshot, snapshotPath, outDir) {
  const answers = snapshot.questions.reduce((n, q) => n + q.responsesTotal, 0);
  const wideAnswers = snapshot.questions.reduce((n, q) => n + q.wideMentionResponses, 0);
  const withWide = snapshot.models.filter((m) => m.wide.options.length > 0).length;
  console.log('\n— 수집 완료 —');
  console.log(`· 질문 ${snapshot.questions.length}개 · 답변 ${answers}편 (그중 와이드 언급 ${wideAnswers}편)`);
  console.log(`· 모델 ${snapshot.models.length}개 (와이드 옵션 확인 ${withWide}개)`);
  if (snapshot.stats) {
    const s = snapshot.stats;
    console.log(
      `· 러닝화 질문 ${s.shoeQuestionCount}개/답변 ${s.shoeAnswers}편 — 발볼·와이드 언급 ${s.shoeWideAny}편, 그중 2E/4E 표기 ${s.shoeWideGrade}편`,
    );
    console.log(
      `· 발볼 질문 답변 ${s.wideAnswers}편 — 2E/4E 언급 ${s.wideGradeMentions}편 · 교집합 모델 ${s.intersectionCount}개 (3곳 이상 호명 ${s.topModelCount}개 중 ${s.topModelIntersection}개)`,
    );
  }
  for (const m of snapshot.models.slice(0, 8)) {
    const tier = !m.wide.verified ? '확인 못 함' : m.wide.sourceKind === 'third_party' ? '제3자 참고' : '제조사 공식';
    console.log(
      `   ${String(m.aiCount).padStart(2)}/${m.aiTotal}  ${m.name}  ·  와이드: ${m.wide.options.length ? m.wide.options.join('/') : m.wide.verified && m.wide.sourceKind !== 'third_party' ? '없음' : '확인 못 함'} (${tier})`,
    );
  }
  for (const fact of snapshot.unspoken) {
    console.log(`· AI가 말하지 않은 것 — ${fact.stat}: ${fact.statement}`);
  }
  console.log(`· 스냅샷: ${path.relative(PROJECT_ROOT, snapshotPath)}`);
  console.log('· 화면에 반영하려면: cp data/genrank-<week>.snapshot.json src/data/snapshot.json && npm run build');
  void outDir;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const outDir = path.isAbsolute(args.out) ? args.out : path.resolve(PROJECT_ROOT, args.out);
  await mkdir(outDir, { recursive: true });

  // ── API 없이 raw에서 스냅샷만 재생성 ──────────────────
  if (args.fromRaw) {
    const rawPath = path.isAbsolute(args.fromRaw) ? args.fromRaw : path.resolve(process.cwd(), args.fromRaw);
    const raw = JSON.parse(await readFile(rawPath, 'utf8'));
    const snapshot = await buildSnapshotFromRaw(raw, outDir);
    const snapshotPath = path.join(outDir, `genrank-${snapshot.meta.weekStart}.snapshot.json`);
    await writeFile(snapshotPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    await reportSnapshotPath(snapshotPath);
    printSummary(snapshot, snapshotPath, outDir);
    return;
  }

  const apiKey = process.env.GENRANK_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    console.error(
      'GENRANK_API_KEY 환경변수가 없습니다. 예) GENRANK_API_KEY=grk_... node scripts/fetch-genrank.mjs --probe\n(키는 .env.example 참고 — .env는 커밋하지 마세요)',
    );
    process.exitCode = 1;
    return;
  }

  const log = (line) => console.error(line);
  const client = createGenRankClient({ apiKey, log });
  const now = new Date();
  const kstLimits = limitsFor(now);
  console.log(
    `한치수 × GenRank 수집 — ${now.toISOString()} · 기준 한도 분 ${kstLimits.perMinute}/일 ${kstLimits.perDay}${kstLimits.sunday ? ' (일요일 KST)' : ''}`,
  );

  // 1) 최신 완료 주 확인
  const runsRes = await client.get('/runs', { language: 'ko', weeks: 4 });
  const koRuns = pickKoRuns(runsRes);

  if (args.probe) {
    printProbe({ koRuns, headers: client.limiter.lastHeaders });
    return;
  }

  const latestCompleted = koRuns.find((r) => r.status === 'completed');
  const weekStart = args.week ?? latestCompleted?.week_start ?? null;
  if (!weekStart) {
    console.error('/runs 에서 completed 상태인 한국어 national run 을 찾지 못했습니다. --week YYYY-MM-DD 로 지정해 보세요.');
    process.exitCode = 1;
    return;
  }
  if (process.env.GENRANK_SNAPSHOT_PATH_FILE && process.env.GENRANK_CURRENT_WEEK === weekStart) {
    await reportSnapshotPath('same');
    return;
  }
  const latestAny = koRuns[0];
  if (latestAny && latestAny.week_start !== weekStart) {
    console.log(`· 최신 주 ${latestAny.week_start} 은(는) status=${latestAny.status} — 완료된 ${weekStart} 주로 수집합니다.`);
  }
  console.log(`· 수집 주: ${weekStart} (${weekLabelFromStart(weekStart)})`);

  // 2) 러닝화 카테고리 질문 목록
  const runningQRes = await client.get(`/categories/${RUNNING_CATEGORY_KEY}/questions`, {
    language: 'ko',
    limit: 200,
  });
  const { active, retired } = readQuestionPage(runningQRes);
  const runningQuestions = active
    .map((q) => ({ slug: q.slug, text: q.text, rankScore: q.rank?.score ?? null }));
  console.log(`· 러닝화 질문 ${runningQuestions.length}개: ${runningQuestions.map((q) => q.text).join(' / ')}`);

  // 3) 발볼 질문
  const wideQuestion = await findWideQuestion(client, log);
  if (wideQuestion) {
    console.log(`· 발볼 질문: “${wideQuestion.text}” (${wideQuestion.slug}, ${wideQuestion.categoryName})`);
  } else {
    console.warn('! 발볼 질문을 찾지 못했습니다 — 러닝화 질문만 수집합니다.');
  }

  // 4) 질문별 결과 (개별 라우트 + week 지정: 질문 1개당 요청 1회·쿼터 1)
  const slugs = [...runningQuestions.map((q) => q.slug), ...(wideQuestion ? [wideQuestion.slug] : [])];
  const resultsBySlug = {};
  let methodologyVersion = null;
  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    console.log(`  [${i + 1}/${slugs.length}] /questions/${slug}/results?week=${weekStart}`);
    try {
      const res = await client.get(`/questions/${encodeURIComponent(slug)}/results`, {
        language: 'ko',
        week: weekStart,
      });
      resultsBySlug[slug] = res;
      if (!methodologyVersion) {
        methodologyVersion =
          res?.methodology_version ?? res?.meta?.methodology_version ?? res?.question?.methodology_version ?? null;
      }
    } catch (err) {
      if (err instanceof GenRankApiError && err.code === 'WEEK_NOT_MEASURED') {
        if (process.env.GENRANK_CURRENT_WEEK) throw err;
        console.warn(`  · ${slug}: ${weekStart} 주 측정 전 — 건너뜀`);
        continue;
      }
      throw err;
    }
  }

  const fetchedAt = new Date().toISOString();

  // 5) 원문 스냅샷 저장
  const raw = {
    meta: {
      source: 'GenRank.com',
      attribution: ATTRIBUTION,
      endpoint: GENRANK_BASE_URL,
      language: 'ko',
      weekStart,
      weekLabel: weekLabelFromStart(weekStart),
      fetchedAt,
      methodologyVersion: methodologyVersion ?? 'v?',
      questionCoverage: { active: slugs, retired },
      runs: koRuns.map((r) => ({
        week_start: r.week_start,
        status: r.status,
        questions_total: r.questions_total,
        questions_completed: r.questions_completed,
        completed_at: r.completed_at ?? null,
      })),
      lastRateHeaders: client.limiter.lastHeaders,
      note: 'GenRank.com API v2 원문 응답 저장본(빌드용). 모든 표시에 "출처: GenRank.com"을 붙인다. 키는 포함되지 않는다.',
    },
    categories: {
      running: { key: RUNNING_CATEGORY_KEY, name: RUNNING_CATEGORY_NAME, questions: runningQuestions },
      wide: wideQuestion,
    },
    questions: slugs.map((slug) => ({
      slug,
      results: resultsBySlug[slug] ?? null,
    })),
  };
  const rawPath = path.join(outDir, `genrank-${weekStart}.raw.json`);
  await writeFile(rawPath, JSON.stringify(raw, null, 2) + '\n', 'utf8');
  console.log(`· 원문: ${path.relative(PROJECT_ROOT, rawPath)}`);

  // 6) 화면용 스냅샷
  const snapshot = await buildSnapshotFromRaw(raw, outDir);
  const snapshotPath = path.join(outDir, `genrank-${weekStart}.snapshot.json`);
  await writeFile(snapshotPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  await reportSnapshotPath(snapshotPath);

  // 7) 요약
  printSummary(snapshot, snapshotPath, outDir);
}

main().catch((err) => {
  if (err instanceof GenRankApiError) {
    console.error(`\nGenRank API 오류 [${err.status} ${err.code}]: ${err.message}`);
    if (err.code === 'QUOTA_EXCEEDED') {
      console.error('쿼터가 소진됐습니다. Retry-After(자정 KST까지) 후 다음 날 다시 실행하세요.');
    }
    if (err.status === 401) {
      console.error('키가 거절됐습니다. https://www.genrank.com/api-key 에서 발급한 키인지, 공백·줄바꿈이 섞이지 않았는지 확인하세요.');
    }
  } else {
    console.error(err);
  }
  process.exitCode = 1;
});
