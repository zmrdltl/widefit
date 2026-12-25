import { defineConfig } from 'vitest/config';

// 정적 산출물(dist/)만 배포하는 Vite 구성. base './'라서 하위 경로·GitHub Pages·Vercel·
// Cloudflare Pages 어디에 올려도 자산 경로가 깨지지 않는다.
export default defineConfig({
  base: './',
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
