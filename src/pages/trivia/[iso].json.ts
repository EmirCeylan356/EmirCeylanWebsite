// All questions for one country, fetched by the globe when that country is picked.
// Rows: [question, right, wrong, wrong, extra fact]; the first comes from countries.ts.
import type { APIRoute } from 'astro';
import { COUNTRIES } from '../../data/countries';

const files = import.meta.glob<string[][]>('../../data/trivia/*.json', { eager: true, import: 'default' });

export const getStaticPaths = () => COUNTRIES.map((c) => {
  const more = files[`../../data/trivia/${c.iso}.json`];
  if (!more || more.length < 19 || more.some((r) => r.length !== 5 || new Set(r.slice(1, 4)).size !== 3)) throw new Error(`trivia/${c.iso}.json: missing, short or malformed`);
  return { params: { iso: c.iso }, props: { rows: [[c.q, ...c.options, c.fact], ...more] } };
});

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.rows), { headers: { 'Content-Type': 'application/json' } });
