import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const indexHtml = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const intro = readme.slice(0, readme.indexOf('\n---'));

describe('README — 첫 화면(도입부)에 바로 보여야 할 것', () => {
  it('라이브 주소 · 시연 영상 · 저장소 · 데이터 출처가 맨 위에 있다', () => {
    expect(intro).toContain('https://zmrdltl.github.io/widefit/');
    expect(intro).toContain('https://youtu.be/NBOwdLsorUw');
    expect(readme).not.toContain('wCvm' + '2zuojsA');
    expect(intro).toContain('https://github.com/zmrdltl/widefit');
    expect(intro).toContain('GenRank.com API v2');
    expect(intro).toContain('2026-12-20');
    expect(intro).toContain('7.2');
  });

  it('GenRank.com API v2 경로 4종과 주간 /runs 갱신 구조를 적는다', () => {
    expect(readme).toContain('GET /runs?language=ko&weeks=4');
    expect(readme).toContain('GET /categories/products-sports-running/questions?limit=200');
    expect(readme).toContain('GET /categories?q=신발');
    expect(readme).toContain('GET /questions/{slug}/results?week=2026-12-20');
    expect(readme).toContain('주간 `/runs` 갱신 구조');
    expect(readme).toContain('snapshot-meta.json');
  });

  it('모바일·데스크톱 스크린샷과 테스트 결과를 첫 부분에 보여 준다', () => {
    expect(readme).toContain('docs/screenshots/01-first-screen.png');
    expect(readme).toContain('docs/screenshots/desktop-01-first.png');
    expect(readme).toContain('docs/screenshots/06-insight.png');
    expect(readme).toContain('docs/screenshots/07-revisit.png');
    expect(readme).toMatch(/Test Files\s+\d+ passed/);
    expect(readme).toMatch(/Tests\s+\d+ passed/);
    for (const f of [
      '01-first-screen.png',
      '02-measure-demo.png',
      '03-cross-table.png',
      '04-unspoken.png',
      '04b-citations.png',
      '05-store-card.png',
      '06-insight.png',
      '07-revisit.png',
      '08-model-page.png',
      '09-question-page.png',
      '10-offline-notice.png',
      '11-ai-report.png',
      '12-evidence-drawer.png',
      '14-slow-notice.png',
      '15-week-diff.png',
      '16-brand-report.png',
      '17-error-notice.png',
      '18-fit.png',
      '19-proof.png',
      '20-question.png',
      'card-export.png',
      'desktop-01-first.png',
      'desktop-02-insight.png',
      'desktop-03-cross-table.png',
      'desktop-04-store-card.png',
      'desktop-05-revisit.png',
    ]) {
      expect(existsSync(path.join(ROOT, 'docs', 'screenshots', f))).toBe(true);
    }
  });

  it('맨 위에 최신 빌드 모바일 4컷(첫 화면·측정 결과·추천 목록·브랜드·지난주 변화·AI별 비교)과 예시 결과·실측 표를 보여 준다', () => {
    expect(intro).toContain('docs/screenshots/02-measure-demo.png');
    expect(intro).toContain('docs/screenshots/16-brand-report.png');
    expect(intro).toContain('docs/screenshots/15-week-diff.png');
    expect(intro).toContain('docs/screenshots/11-ai-report.png');
    expect(intro).toContain('## 화면 — 최신 빌드 모바일 390px 4컷');
    expect(intro).toContain('2026-52주 (2026-12-20 기준)');
    expect(intro).toContain('268mm · 발볼 107mm → 남성 2E · 넓음');
    expect(intro).toContain('아식스 노바블라스트5');
    expect(intro).toContain('ASICS Novablast 6');
    expect(intro).toContain('ASICS Novablast 6, 2E 270mm 있나요?');
    expect(intro).toContain('주소별 검색 메타 실측');
    expect(intro).toContain('안정성 — 빈 결과·느린 응답·API 실패 처리');
    expect(intro).toContain('숫자·모델 바로 옆 인라인 원문 링크');
    expect(intro).toContain('다시 찾아올 이유 — 매주 월요일 갱신');
    expect(readme).toContain('docs/screenshots/12-evidence-drawer.png');
    expect(readme).toContain('docs/screenshots/14-slow-notice.png');
    expect(readme).toContain('docs/screenshots/card-export.png');
    expect(readme).toContain('AI별 발볼 넓은 신발 추천 비교');
    expect(intro).toContain('내일 뛸 러닝화 주문하기 전날 밤');
    expect(readme).not.toContain('AI 6곳');
    expect(readme).not.toContain('6곳');
  });

  it('화면 제목이 최신 4컷과 맞고, 탭·공유 전용 모드·별칭 리다이렉트·개인화 PNG를 적는다', () => {
    expect(readme).toContain('## 화면 — 최신 빌드 모바일 390px 4컷');
    expect(readme).not.toContain('핵심 4컷');
    expect(readme).toContain('AI별 비교` | `브랜드별 비교` | `지난주 변화');
    expect(readme).toContain('지난주 변화 탭');
    expect(readme).toContain('공유 조회 전용 모드');
    expect(readme).toContain('이 결과 내 기록에 저장');
    expect(readme).toContain('235/101.2');
    expect(readme).toContain('/widefit/brand/nike/');
    expect(readme).toContain('AI 추천 30개 중 내 넓음(2E) 발 기준 후보 8개 · 사이즈 범위 확인 4개, 나머지 4개는 매장에서 확인');
    expect(readme).toContain('매장 확인 후보 8개 (사이즈 범위 미확인)');
    expect(readme).toContain('1440×1454');
    expect(readme).toContain('8,566px(10.2화면)');
    expect(readme).toContain('공유로 저장한 측정값으로 계산했어요.');
    expect(readme).toContain('02 상단');
    expect(readme).toContain('정적 45페이지(+영문 별칭 4·404)');
    expect(readme).toContain('모바일 20 · 카드 PNG 1 · 데스크톱 5');
    expect(readme).not.toContain('정적 36페이지');
    expect(readme).not.toContain('1440×1398');
    expect(readme).not.toContain('모바일 11 · 데스크톱 5');
  });

  it('사진·저장 범위 안내가 정확하다', () => {
    expect(readme).toContain(
      '사진은 저장하거나 보내지 않아요. 이 브라우저에 측정 숫자·찜·저장한 카드·비교용 모델 목록이 남아요.',
    );
    expect(readme).toContain('localStorage');
  });

  it('meenseek 0건 · API 키 0건 · 딱딱한 ~습니다 말투 0건', () => {
    expect(readme.toLowerCase()).not.toContain('meenseek');
    expect(indexHtml.toLowerCase()).not.toContain('meenseek');
    expect(readme).not.toContain('grk_');
    expect(indexHtml).not.toContain('grk_');
    expect(readme).not.toContain('습니다');
    expect(readme).not.toContain('입니다');
  });
});
