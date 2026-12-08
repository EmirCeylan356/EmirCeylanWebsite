// Static OG images for the fixed pages. Blog posts get their own endpoint at
// src/pages/og/blog/[slug].png.ts. Rendered at build time; see src/lib/og.ts.
import type { APIRoute, GetStaticPaths } from 'astro';
import { renderOg, OG_HEADERS, type OgOptions } from '../../lib/og';
import { SITE, FEATURES } from '../../lib/site';

const PAGES: Record<string, OgOptions> = {
  default: { title: 'Applied AI that shows its work.', subtitle: 'LLM agents, evaluation, and ML on real-world data. CS student at Sabancı University, class of 2027.', kicker: SITE.name },
  hobbies: { title: 'Off-screen.', kicker: 'Hobbies /', subtitle: 'Oil painting, archery, jiu-jitsu, chess, and 33 countries.' },
  now: { title: 'What I’m doing now.', kicker: 'Now /', subtitle: 'Senior year in Istanbul, building LLM agents, looking for applied AI work.' },
  uses: { title: 'What I use.', kicker: 'Uses /', subtitle: 'Editor, stack, tooling and hardware.' },
  blog: { title: 'Notes on AI, evaluation, and building things.', kicker: 'Blog /', subtitle: 'Written in a plain first-person engineering voice.' },
  '404': { title: 'Route not found.', kicker: '404 /', subtitle: 'The page you asked for does not exist.' },
};

const OFF = new Set([!FEATURES.now && 'now', !FEATURES.blog && 'blog'].filter(Boolean));
export const getStaticPaths: GetStaticPaths = () => Object.keys(PAGES).filter((page) => !OFF.has(page)).map((page) => ({ params: { page } }));

export const GET: APIRoute = async ({ params }) => {
  const opts = PAGES[params.page as string];
  const png = await renderOg(opts);
  return new Response(png.slice().buffer as ArrayBuffer, { headers: OG_HEADERS });
};
