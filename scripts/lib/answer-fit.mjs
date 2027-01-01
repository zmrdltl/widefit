import { resolveOptionEvidence } from './page-meta.mjs';

// AI가 무엇을 언급했는지와 그 옵션의 사이즈를 누가 기록했는지는 별개다.
// 첫 HTML과 브라우저가 같은 분모를 쓰고, 누락·불일치가 있으면 집계를 내리지 않는다.
const isRow = v => v != null && typeof v === 'object' && !Array.isArray(v);
const rowsOf = v => Array.isArray(v) && Array.from(v).every(isRow);
const key = v => typeof v === 'string' && v.length > 0 && v === v.trim();

export function panelStatus(snap) {
  const { models, panel } = snap ?? {};
  if (!rowsOf(models) || (panel != null && !rowsOf(panel))) return 'inconsistent';
  if (!models.length) return 'no-data';
  if (!models.some(m => m.aiCount != null || m.aiTotal != null)) return 'no-data';
  const ids = new Set((panel ?? []).map(p => p.id));
  if (!ids.size || ids.size !== panel.length || [...ids].some(id => !key(id))) return 'inconsistent';
  for (const m of models) {
    if (m.aiTotal !== ids.size) return 'inconsistent';
    if (m.aiCount != null && (!Number.isInteger(m.aiCount) || m.aiCount < 0 || m.aiCount > ids.size)) return 'inconsistent';
  }
  if (!models.some(m => m.aiCount > 0)) return 'no-data';
  return models.every(m => m.aiCount > 0) ? 'ok' : 'inconsistent';
}

export function answerStatus(snap) {
  const status = panelStatus(snap);
  if (status !== 'ok') return status;
  const { panel, questions, answers, models, stats } = snap;
  if (!rowsOf(answers) || !rowsOf(questions) || !isRow(stats) ||
      questions.some(q => !key(q.id)) || new Set(questions.map(q => q.id)).size !== questions.length)
    return 'inconsistent';
  const expected = snap.meta?.questionCoverage?.active;
  if (snap.meta?.questionCoverage !== undefined && (!Array.isArray(expected) ||
      expected.length !== questions.length || new Set(expected).size !== expected.length ||
      questions.some(q => !expected.includes(q.id)))) return 'inconsistent';
  if (!answers.length || !questions.length) return 'no-data';
  const shoe = questions.filter(q => q.role === 'shoe');
  const groups = new Map(shoe.map(q => [q.id, new Set()]));
  const votes = new Map(models.map(m => [m.entitySlug, new Set()]));
  if (groups.size !== shoe.length || votes.size !== models.length || new Set(models.map(m => m.id)).size !== models.length ||
      models.some(m => !key(m.entitySlug) || !key(m.id)) || stats?.shoeAnswers !== answers.length || stats.shoeQuestionCount !== shoe.length ||
      !Number.isInteger(stats.minAiCount) || stats.minAiCount < 1 || models.some(m => m.aiCount < stats.minAiCount) ||
      stats.shoeWideAny !== answers.filter(a => a.wideMention).length || stats.shoeWideGrade !== answers.filter(a => a.gradeMention).length)
    return 'inconsistent';
  for (const a of answers) {
    const group = groups.get(a.questionId);
    if (!group || group.has(a.aiId) || !panel.some(p => p.id === a.aiId) ||
        typeof a.wideMention !== 'boolean' || typeof a.gradeMention !== 'boolean' || (a.gradeMention && !a.wideMention) ||
        !Array.isArray(a.modelSlugs) || new Set(a.modelSlugs).size !== a.modelSlugs.length) return 'inconsistent';
    group.add(a.aiId);
    for (const slug of a.modelSlugs) {
      if (!votes.has(slug)) return 'inconsistent';
      votes.get(slug).add(a.aiId);
    }
  }
  for (const q of shoe) {
    if (groups.get(q.id).size !== panel.length || q.responsesTotal !== panel.length ||
        q.wideMentionResponses !== answers.filter(a => a.questionId === q.id && a.wideMention).length) return 'inconsistent';
  }
  for (const m of models) {
    const ids = votes.get(m.entitySlug);
    if (ids.size !== m.aiCount || !Array.isArray(m.aiIds) || new Set(m.aiIds).size !== ids.size ||
        m.aiIds.length !== ids.size || !m.aiIds.every(id => ids.has(id))) return 'inconsistent';
  }
  return 'ok';
}

// 정적 빌드는 부분 집계를 내보내지 않는다. 디스크를 건드리기 전에 명시적으로 중단한다.
// API 연결 전 데모는 별도로 표시한 샘플이며 패널·답변 원문이 없다.
export function assertRenderableSnapshot(snap) {
  const sample = snap?.meta?.mode === 'MOCK' && snap.meta.mockLabel &&
    rowsOf(snap.models) && rowsOf(snap.questions) && snap.answers == null && snap.panel == null;
  if (sample || (snap?.meta?.mode === 'LIVE' && answerStatus(snap) === 'ok')) return;
  const error = new Error('답변과 AI 집계를 검증할 수 없어 정적 페이지 생성을 보류했어요.');
  error.code = 'SNAPSHOT_INCONSISTENT';
  throw error;
}

// 2E 요청에 4E 대안이나 '와이드'라는 포괄 표기를 끼워 넣지 않는다.
// 다른 성별·다른 폭·모델 공통 범위·과거 기록은 이 비교에서 모두 제외한다.
export function answerFit(snap, code, mm, officialOnly = false) {
  if (!['2E','4E'].includes(code) || !Number.isFinite(mm) || mm <= 0 || answerStatus(snap) !== 'ok') return null;
  return matchSize(snap, code, mm, officialOnly);
}

function rangeRecords(snap, code, officialOnly) {
  const matches = [];
  for (const model of snap.models) {
    const w = model.wide;
    const range = w?.optionRanges?.[code];
    if (w?.verified !== true || !Array.isArray(w.options) || !w.options.includes(code) || !Number.isFinite(range?.minMm) || !Number.isFinite(range?.maxMm) ||
        range.minMm <= 0 || range.maxMm < range.minMm) continue;
    const record = resolveOptionEvidence(w, code, 'men');
    if (!record.fromOptionEvidence || record.unavailable || !['official','retailer'].includes(record.tier) ||
        (record.tier === 'official' ? !record.url?.startsWith('https://') : officialOnly)) continue;
    matches.push({ model, range, record });
  }
  return matches;
}

function matchSize(snap, code, mm, officialOnly) {
  const matches = rangeRecords(snap, code, officialOnly)
    .filter(({range}) => range.minMm <= mm && mm <= range.maxMm);
  const rows = snap.answers.map(answer => ({
    answer,
    matches: matches.filter(hit => answer.modelSlugs.includes(hit.model.entitySlug)),
  }));
  const mentioned = rows.filter(row => row.answer.wideMention);
  const hits = mentioned.filter(row => row.matches.length);
  return { rows, matches, mentioned: mentioned.length, hits: hits.length };
}

export function fitHeadline(result) {
  return result.mentioned
    ? `발볼을 언급한 ${result.mentioned}편 중 ${result.hits}편`
    : '발볼을 언급한 답변이 없어요';
}

export function fitChange(previous, current) {
  if (!previous || !current) return null;
  const difference = (a, b) => a.matches.filter(x => !b.matches.some(y => x.model.id === y.model.id));
  return { entered: difference(current, previous), dropped: difference(previous, current) };
}

// 같은 답변에서 2E 또는 4E 표기를 요구할 때 사라지는 '모델'을 구한다.
// 표기 없는 답변 하나가 사라져도, 표기 있는 다른 답변에 같은 모델이 남으면 제외한다.
export function compareGradeFilter(result) {
  const all = result.rows.filter(row => row.answer.wideMention);
  const coded = all.filter(row => row.answer.gradeMention);
  const summarize = rows => {
    const ids = new Set(rows.flatMap(row => row.matches.map(hit => hit.model.id)));
    return {
      answers: rows.length, hits: rows.filter(row => row.matches.length > 0).length,
      models: result.matches.filter(hit => ids.has(hit.model.id)),
    };
  };
  const broad = summarize(all);
  const narrow = summarize(coded);
  const missed = broad.models.filter(hit => !narrow.models.some(x => x.model.id === hit.model.id))
    .map(hit => ({ hit, answers: all.filter(row => row.matches.some(x => x.model.id === hit.model.id)).map(row => row.answer) }));
  return { broad, narrow, missed };
}

export function comparisonTitle({broad, missed}) {
  if (!broad.models.length) return '발볼을 언급한 답에서 일치 기록을 못 찾았어요';
  return missed.length
    ? `2E나 4E가 적힌 답만 보면 놓치는 모델 ${missed.length}개`
    : '2E나 4E가 적힌 답만 봐도 같은 모델이 남아요';
}

// 화면에서 고를 수 있는 치수마다 같은 두 답변 집합을 대조한다.
// 기록 범위에 포함됐다고 해서 판매 중이거나 재고가 있다는 뜻은 아니다.
export const fitSizes = Object.freeze(Array.from({length: 29}, (_, i) => 210 + i * 5));

export function sizeCoverage(snap, officialOnly = false) {
  if (answerStatus(snap) !== 'ok') return null;
  return ['2E', '4E'].map(code => {
    const sizes = fitSizes.map(mm => {
      const { broad, narrow, missed } = compareGradeFilter(matchSize(snap, code, mm, officialOnly));
      return { mm, before: broad.models.length, after: narrow.models.length,
        missing: missed.map(({hit}) => hit.model.name) };
    });
    const comparable = sizes.filter(point => point.before > 0).length;
    const affected = sizes.filter(point => point.missing.length > 0).length;
    return {code, sizes, comparable, affected};
  });
}

export function coverageLabel(row) {
  if (!row.comparable) return `${row.code}는 비교할 사이즈가 없어요`;
  if (!row.affected) return `${row.code}는 비교한 ${row.comparable}개 사이즈 모두 같은 모델이 남아요`;
  return `${row.code}는 ${row.comparable}개 사이즈 중 ${row.affected}개에서 모델이 빠져요`;
}

// 선택 밖의 모델도 같은 축에 남겨, 범위 밖과 폭 표기가 없는 답을 구별한다.
// 화면과 PNG가 같은 판정, 순서, 축을 사용한다. 범위 사이의 재고는 추론하지 않는다.
export function modelRuler(snap, code, mm, officialOnly = false) {
  if (!fitSizes.includes(mm) || !['2E','4E'].includes(code) || answerStatus(snap) !== 'ok') return null;
  const entries = rangeRecords(snap, code, officialOnly).map(({model,range,record}) => {
    const answers = snap.answers.filter(a => a.wideMention && a.modelSlugs.includes(model.entitySlug));
    const inside = range.minMm <= mm && mm <= range.maxMm;
    const grade = answers.some(a => a.gradeMention);
    return { id:model.id, name:model.name, ...range, inside, grade, wide:answers.length > 0,
      source:record.tier, missed:inside && answers.length > 0 && !grade };
  });
  const start = Math.floor(Math.min(mm, ...entries.map(e=>e.minMm)) / 5) * 5 - 5;
  const end = Math.ceil(Math.max(mm, ...entries.map(e=>e.maxMm)) / 5) * 5 + 5;
  return { entries, start, end, mm, code, officialOnly, edition:snap.meta.edition };
}
