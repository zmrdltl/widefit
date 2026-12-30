/**
 * 첫 화면 '직접 세어 본 발견' 한 줄을 카톡·메시지에 붙여 넣을 공유 문장으로 만든다.
 * 화면에 보이는 발견 문장(.finding-line)을 그대로 이어 붙이고, 앱 주소만 덧붙인다 —
 * 공유 문장에 화면에 없는 숫자를 새로 지어 넣지 않는다.
 */
export const FINDING_SHARE_TITLE = '한치수 — 직접 세어 본 발견';

export function buildFindingShareText(lines: readonly string[], url: string): string {
  const body = lines
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join(' ');
  return `직접 세어 본 발견 — ${body}\n신용카드 한 장으로 발볼 재고, 발볼 넓은 사이즈 있는 신발만 골라 주는 무료 웹앱 한치수: ${url}`;
}
