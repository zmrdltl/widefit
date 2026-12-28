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
    expect(intro).toContain('https://youtu.be/wCvm2zuojsA');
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

  it('맨 위에 새 라이브 화면 2×2 표와 AI 성적표·근거 드로어·PNG 카드를 보여 준다', () => {
    expect(intro).toContain('docs/screenshots/11-ai-report.png');
    expect(intro).toContain('docs/screenshots/12-evidence-drawer.png');
    expect(intro).toContain('docs/screenshots/14-slow-notice.png');
    expect(intro).toContain('docs/screenshots/15-week-diff.png');
    expect(intro).toContain('docs/screenshots/card-export.png');
    expect(intro).toContain('AI별 발볼 넓은 신발 추천 비교');
    expect(intro).toContain('2026-52주 (2026-12-20 기준)');
    expect(readme).not.toContain('AI 6곳');
  });

  it('화면 제목이 핵심 화면 8컷(이미지 8장)과 맞고, 12차 변화(탭·공유 전용 모드·별칭 리다이렉트·개인화 PNG)를 적는다', () => {
    expect(readme).toContain('## 화면 — 모바일 390×844 핵심 화면 8컷');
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
    expect(readme).toContain('모바일 15 · 카드 PNG 1 · 데스크톱 5');
    expect(readme).not.toContain('정적 36페이지');
    expect(readme).not.toContain('1440×1398');
    expect(readme).not.toContain('모바일 11 · 데스크톱 5');
  });

  it('사진·저장 범위 안내가 정확하다', () => {
    expect(readme).toContain(
      '사진은 서버로 보내거나 기기에 저장하지 않아요. 측정 숫자·찜한 모델만 이 기기 브라우저에 저장돼요.',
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
