// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';

// Unlisted routes (link-based privacy). They must never appear in the sitemap.
// Keep in sync with UNLISTED_PATHS in src/lib/site.ts and public/robots.txt.
const UNLISTED = ['/work-4b8b954c2493/', '/cv-4b8b954c2493/', '/visitor-gallery-admin/', '/gallery-088c0fbff746/', '/admin/'];

// Hash-only file names for the browser bundle. Vite otherwise names a JS/CSS chunk
// shared by several pages after one of them, which put an unlisted slug
// (/_astro/cv-4b8b954c2493.*.css) into every public page once the gallery pages were
// switched off. privacy-check.mjs catches that; this prevents it. Assets (CSS,
// images) are emitted by Astro's server build, so their rule applies to both builds;
// the JS rules apply to the browser build only, because in the server build they
// would write server chunks (with all profile data) into the public _astro/ folder.
const hashOnlyClientNames = {
  name: 'hash-only-client-names',
  /** @param {any} _ @param {{ isSsrBuild?: boolean }} env */
  config(_, env) {
    const assetFileNames = '_astro/[hash][extname]';
    const output = env.isSsrBuild
      ? { assetFileNames }
      : { assetFileNames, entryFileNames: '_astro/[hash].js', chunkFileNames: '_astro/[hash].js' };
    return { build: { rollupOptions: { output } } };
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://www.emirceylan.com',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !UNLISTED.some((u) => page.includes(u.replace(/\/$/, ''))) && !page.includes('/og/') && !page.includes('/404') && !page.includes('/studio'),
      changefreq: 'monthly',
      lastmod: new Date(),
    }),
  ],
  // /visitor-gallery/ (old public URL) is redirected in vercel.json (301 on the
  // edge, no HTML that could leak the new slug).
  image: { service: { entrypoint: 'astro/assets/services/sharp' } },
  vite: {
    plugins: [tailwindcss(), hashOnlyClientNames],
    // Never inline bundled scripts into the HTML: the CSP in vercel.json allows
    // only same-origin script files plus one hashed bootstrap line in Layout.
    build: { assetsInlineLimit: 0 },
  },
});
