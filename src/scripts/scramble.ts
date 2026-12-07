// ── Text scramble ──────────────────────────────────────────────────────────
// The same "appearing words" effect as the hero name, for smaller pieces of
// text: random glyphs resolve left to right into the final string. Used by
// the work console (metric readout) and the hobbies page headline.
// Under prefers-reduced-motion the final text is set at once.
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=<>/';
const running = new WeakMap<HTMLElement, number>();

export function scrambleTo(el: HTMLElement, finalText: string, duration = 520): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prev = running.get(el);
  if (prev) cancelAnimationFrame(prev);
  if (reduced) { el.textContent = finalText; return; }

  const chars = [...finalText];
  const start = performance.now();
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    // Each glyph resolves at its own moment, left to right.
    const resolved = Math.floor(t * (chars.length + 2)) - 1;
    el.textContent = chars
      .map((ch, i) => (i <= resolved || ch === ' ' || ch === '.' || ch === '·' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
      .join('');
    if (t < 1) running.set(el, requestAnimationFrame(frame));
    else { el.textContent = finalText; running.delete(el); }
  };
  running.set(el, requestAnimationFrame(frame));
}
