// Country shapes for the /hobbies globe, built once and fetched only when the globe is near.
import type { APIRoute } from 'astro';
import { COUNTRIES } from '../data/countries';
import { buildGlobe } from '../lib/travel-map';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(buildGlobe(COUNTRIES)), { headers: { 'Content-Type': 'application/json' } });
