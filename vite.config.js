import { defineConfig } from 'vite'
// GitHub Pages가 main 브랜치의 docs/ 폴더를 그대로 서비스한다
const pages = ['curling', 'yut', 'yacht', 'golf', 'tank', 'holdem', 'hospital']
export default defineConfig({
  base: './',
  build: { outDir: 'docs', chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: 'index.html', ...Object.fromEntries(pages.map((p) => [p, `${p}/index.html`])) } } },
})
