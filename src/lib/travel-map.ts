// ── Travel map, rendered once at build time ────────────────────────────────
// Turns the visited-country list on /hobbies into a static SVG: every country
// in the frame drawn faintly, visited ones in crimson, home brighter. No map
// library ships to the browser; the output is plain path strings.
// Data: Natural Earth via the `world-atlas` package, public domain. The 1:110m
// set keeps the inline SVG around 40 KB; a visited country too small for it
// (Andorra) is taken from the 1:50m set instead.
import { geoArea, geoNaturalEarth1, geoPath, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import world110 from 'world-atlas/countries-110m.json';
import world50 from 'world-atlas/countries-50m.json';

/** Names in Natural Earth that differ from the names shown on the page. */
const NE_NAME: Record<string, string> = {
  'Bosnia and Herzegovina': 'Bosnia and Herz.',
  'Czech Republic': 'Czechia',
  'North Macedonia': 'Macedonia',
};

export interface MapCountry { iso: string; name: string; d: string; cx: number; cy: number; small: boolean; home: boolean }
export interface TravelMap { width: number; height: number; land: string; visited: MapCountry[]; missing: string[] }

/** Every country at 1:110m, plus visited ones that only exist at 1:50m (Andorra). */
function loadFeatures(countries: { name: string }[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const load = (topo: any) => (feature(topo, topo.objects.countries) as unknown as { features: any[] }).features;
  const coarse = load(world110);
  const coarseNames = new Set(coarse.map((f) => f.properties.name));
  const wanted = new Set(countries.map((c) => NE_NAME[c.name] ?? c.name));
  const extra = load(world50).filter((f) => wanted.has(f.properties.name) && !coarseNames.has(f.properties.name));
  return [...coarse, ...extra];
}

/** One country for the browser globe: display name, ISO code if visited, label point, shape. */
export interface GlobeCountry { n: string; iso?: string; c: [number, number]; g: GeoJSON.Geometry }

export function buildGlobe(countries: { iso: string; name: string }[]): GlobeCountry[] {
  const visited = new Map(countries.map((c) => [NE_NAME[c.name] ?? c.name, c]));
  return loadFeatures(countries).map((f) => {
    const v = visited.get(f.properties.name);
    // Label point = centroid of the biggest piece, so France is in Europe, not mid-Atlantic.
    const parts: GeoJSON.Polygon[] = f.geometry.type === 'Polygon'
      ? [f.geometry]
      : f.geometry.coordinates.map((coordinates: number[][][]) => ({ type: 'Polygon', coordinates }));
    const biggest = parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
    // Two decimals (about 1 km) is finer than the source data.
    const g = JSON.parse(JSON.stringify(f.geometry, (_, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x)));
    return { n: v?.name ?? f.properties.name, iso: v?.iso, c: geoCentroid(biggest), g };
  });
}

export function buildTravelMap(countries: { iso: string; name: string; home?: boolean }[], width = 1000): TravelMap {
  const features = loadFeatures(countries);

  // Frame: Portugal to Japan, Scandinavia to Malaysia. Fitting a grid of points
  // over that box keeps the fit stable whatever the projection's curvature.
  const frame = { type: 'MultiPoint' as const, coordinates: [] as [number, number][] };
  for (let lon = -12; lon <= 148; lon += 4) for (let lat = -4; lat <= 66; lat += 5) frame.coordinates.push([lon, lat]);
  const height = Math.round(width * 0.5);
  const projection = geoNaturalEarth1().rotate([-68, 0]).fitExtent([[8, 8], [width - 8, height - 8]], frame).clipExtent([[0, 0], [width, height]]);
  const path = geoPath(projection).digits(0);

  const visitedNames = new Map(countries.map((c) => [NE_NAME[c.name] ?? c.name, c]));
  const land: string[] = [];
  const visited: MapCountry[] = [];
  for (const f of features) {
    const d = path(f);
    if (!d) continue;
    const c = visitedNames.get(f.properties.name);
    if (!c) { land.push(d); continue; }
    const [cx, cy] = projection(geoCentroid(f)) ?? [0, 0];
    const area = path.area(f);
    visited.push({ iso: c.iso, name: c.name, d, cx: Math.round(cx * 10) / 10, cy: Math.round(cy * 10) / 10, small: area < 40, home: !!c.home });
  }
  const found = new Set(visited.map((v) => v.iso));
  const missing = countries.filter((c) => !found.has(c.iso)).map((c) => c.name);
  return { width, height, land: land.join(''), visited, missing };
}
