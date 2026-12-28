/**
 * 화면 문구 도우미.
 *
 * 사용자 지시(2026-12-28): "AI 6곳"처럼 어딘지도 알려 주지 않는 숫자만 보여 주지 말고,
 * "AI가 추천한 러닝화" · "AI별 비교"처럼 자연스러운 말로 쓰고,
 * 개별 AI 이름은 접힘 <details> 안이나 비교 표 각 행에만 둔다.
 */

const KOREAN_NUMERALS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];

/** 1~10은 한글 수사(한·두·세 …), 그 밖은 숫자 그대로. 예) 2 → '두' */
export function koreanCount(n: number): string {
  return KOREAN_NUMERALS[n] ?? String(n);
}
