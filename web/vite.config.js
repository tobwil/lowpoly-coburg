import { defineConfig } from 'vite';
import { writeSharePages } from './scripts/share-pages.mjs';

// after the build: static share pages with link previews (/s/<id>/), see scripts/share-pages.mjs
const sharePages = () => {
  let outDir = 'dist';
  return {
    name: 'share-pages',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() { console.log(`share pages: ${writeSharePages(outDir)}`); },
  };
};

export default defineConfig({ base: './', plugins: [sharePages()] });
