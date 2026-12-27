import { defineConfig } from 'vitest/config';

// 정적 산출물(dist/)만 배포하는 Vite 구성. 사이트 루트는 GitHub Pages 프로젝트 주소(/widefit/)라
// 하위 정적 페이지(/widefit/model/<slug>/ 등)에서도 자산·아이콘 경로가 깨지지 않게 루트 기준으로 둔다.
export default defineConfig({
  base: '/widefit/',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs', 'tests/**/*.test.{ts,mjs}'],
  },
});
