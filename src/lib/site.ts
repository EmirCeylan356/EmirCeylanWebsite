/**
 * Site-wide constants. Single source of truth for identity strings that show
 * up in <head>, the header, JSON-LD, RSS, and the OG image generator.
 *
 * Facts here are limited to what is safe on PUBLIC pages (see the privacy
 * note in src/data/profile.ts for the public/private split).
 */
export const SITE = {
  url: 'https://www.emirceylan.com',
  name: 'Emir Ceylan',
  /** The one brand line, used verbatim in the header, title, and OG image. */
  tagline: 'APPLIED AI / LLM AGENTS',
  /** Title-case version of the tagline, used in the home page <title>. */
  taglineTitle: 'Applied AI / LLM Agents',
  /** Sentence-case version for meta descriptions and JSON-LD jobTitle. */
  role: 'Applied AI engineer in training: LLM agents, evaluation, and ML on real-world data',
  description:
    'Emir Ceylan is a Computer Science student at Sabancı University (class of 2027) who builds applied AI systems and the evaluation that keeps them honest: LLM agents, multi-agent pipelines, and machine learning on real-world data. Started in medical AI; now works across healthcare, finance, law and software.',
  email: 'emir.ceylan@sabanciuniv.edu',
  github: 'https://github.com/EmirC356',
  linkedin: 'https://www.linkedin.com/in/emir-ceylan/',
  location: 'Istanbul, Türkiye',
  university: 'Sabancı University',
  gradYear: 2027,
  locale: 'en_US',
} as const;

/**
 * Sections switched off while they have no content (2026-12-08, Emir: "disable Blog,
 * Now and Visitor gallery for now since they are empty"). A false flag hides every
 * link to the section. The pages themselves are not built because their files carry
 * a leading underscore, which Astro skips. To turn one back on, set its flag to true
 * AND rename its files back:
 *   blog           src/pages/_blog/ → blog/, src/pages/_rss.xml.ts → rss.xml.ts,
 *                  src/pages/og/_blog/ → og/blog/
 *   now            src/pages/_now.astro → now.astro
 *   visitorGallery src/pages/_gallery-088c0fbff746.astro → gallery-088c0fbff746.astro,
 *                  src/pages/_visitor-gallery-admin.astro → visitor-gallery-admin.astro
 */
export const FEATURES = {
  blog: false,
  now: false,
  visitorGallery: false,
} as const;

/**
 * Unlisted routes. Link-based privacy, NOT authentication. These must:
 *  - render <meta name="robots" content="noindex, nofollow"> (Layout `noindex`)
 *  - be excluded from sitemap.xml (astro.config.mjs filter)
 *  - be Disallow-ed in robots.txt (public/robots.txt)
 *  - never be linked from a public page, the header, or the footer
 */
export const UNLISTED_PATHS = [
  '/work-4b8b954c2493/',
  '/cv-4b8b954c2493/',
  '/visitor-gallery-admin/',
  '/admin/',
] as const;

export const isUnlisted = (pathname: string) =>
  UNLISTED_PATHS.some((p) => pathname === p || pathname === p.replace(/\/$/, ''));
