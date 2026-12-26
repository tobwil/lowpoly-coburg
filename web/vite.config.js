import { defineConfig } from 'vite';
import { writeSharePages } from './scripts/share-pages.mjs';
import { writeSeoPages } from './scripts/seo-pages.mjs';

// after the build: static share pages with link previews (/s/<id>/, scripts/share-pages.mjs) and the text pages,
// sitemap, robots.txt and llms.txt for search engines and AI assistants (scripts/seo-pages.mjs)
const sharePages = () => {
  let outDir = 'dist';
  return {
    name: 'share-pages',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      console.log(`share pages: ${writeSharePages(outDir)}`);
      console.log(`seo pages: ${writeSeoPages(outDir)}`);
    },
  };
};

// The three.js core gets a file of its own: it is most of the code (about 630 kB, 155 kB gzip, and
// needed for the first picture) and changes far less often than the app, so returning visitors keep
// it in their cache across deploys (assets/ is cached as immutable, see netlify.toml). Its add-ons
// stay with the code that uses them, e.g. the fat lines with the lazily loaded tour route.
const threeCore = (id) => (/[\\/]node_modules[\\/]three[\\/]build[\\/]/.test(id) ? 'three' : null);

export default defineConfig({
  base: './',
  plugins: [sharePages()],
  build: {
    // the map, and the teacher page for class tours (schule/index.html, src/schule-page.js)
    rolldownOptions: { input: { index: 'index.html', schule: 'schule/index.html' }, output: { codeSplitting: { groups: [{ name: threeCore, debugName: 'three' }] } } },
    chunkSizeWarningLimit: 700, // the three.js core alone is ~630 kB and cannot be split further
  },
});
