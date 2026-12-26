// ── Rendered pictures ──────────────────────────────────────────────────────
// Sheets made in Blender (scripts/word-art), fetched when a word is armed. Decoded once and kept, so
// a scene that is built again after a resize costs nothing. A sheet that fails to load is null and
// the scene plays without that layer.
const sheets = new Map<string, Promise<ImageBitmap | null>>();
export function sheet(name: string) {
  let s = sheets.get(name);
  if (!s) { s = fetch(`/words/${name}.webp`).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => createImageBitmap(b)).catch(() => { sheets.delete(name); return null; }); sheets.set(name, s); }
  return s;
}
/** Draw cell `i` of a sheet with `cols` columns of w × h pixels, centred on 0, 0 and `size` wide. */
export function cell(g: CanvasRenderingContext2D, s: ImageBitmap | null, i: number, cols: number, w: number, h: number, size: number) {
  if (s) g.drawImage(s, (i % cols) * w, Math.floor(i / cols) * h, w, h, -size / 2, (-size * h) / w / 2, size, (size * h) / w);
}
