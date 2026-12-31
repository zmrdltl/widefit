// 질문 목록과 답변은 별도 요청이다. 답변으로 기대 질문 목록을 역산하지 않는다.
export function readQuestionPage(page, limit = 200) {
  const rows = page?.questions;
  if (!Array.isArray(rows) || !rows.length || rows.length >= limit ||
      rows.some(q => !q || typeof q.slug !== 'string' || !q.slug.trim() || q.slug.trim() !== q.slug) ||
      new Set(rows.map(q => q.slug)).size !== rows.length)
    throw new Error('질문 목록이 비었거나 잘렸거나 중복됐어요.');
  for (const m of [page, page.pagination, page.meta, page.meta?.pagination].filter(Boolean)) {
    if (m.has_more || m.hasMore || m.next_cursor || m.next_page || m.next || m.nextCursor ||
        Number(m.offset ?? 0) !== 0 || Number(m.page ?? 1) > 1 || Number(m.total_pages ?? 1) > 1 ||
        [m.total, m.total_count, m.total_questions].some(n => n != null && Number(n) !== rows.length))
      throw new Error('질문을 전부 받지 못해 이번 갱신을 보류해요.');
  }
  return { active: rows.filter(q => q.status !== 'retired'), retired: rows.filter(q => q.status === 'retired').map(q => q.slug) };
}

// 카테고리의 total 자체가 없거나 과소 보고돼도 이전에 수집한 질문이 사라지면 보류.
// 삭제는 API가 명시적으로 retired로 돌려준 경우만 허용한다.
export function coversPreviousQuestions(current, next) {
  if (next?.meta?.mode !== 'LIVE' || !Array.isArray(next.questions)) return false;
  const now = new Map(next.questions.map(q => [q.id, q.role]));
  const coverage = next.meta.questionCoverage;
  const retired = coverage?.retired ?? [];
  if (!Array.isArray(retired) || retired.some(id => typeof id !== 'string' || now.has(id)) ||
      new Set(retired).size !== retired.length) return false;
  return current.questions.every(q => now.get(q.id) === q.role || retired.includes(q.id));
}
