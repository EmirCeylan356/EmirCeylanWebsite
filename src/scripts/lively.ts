// ── Small reactions to scrolling ───────────────────────────────────────────
// Section titles rise letter by letter as they come into view, and the marquee and the
// painting wall lean with scroll speed. Nothing here runs under reduced motion.
export function initLively() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-up'); io.unobserve(e.target); }
  }, { threshold: 0.4 });
  document.querySelectorAll<HTMLElement>('.section-title').forEach((h) => {
    const text = h.textContent!.trim();
    const real = document.createElement('span'), show = document.createElement('span');
    real.className = 'sr-only'; real.textContent = text;
    show.className = 'rise'; show.setAttribute('aria-hidden', 'true');
    [...text].forEach((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--n', String(i)); show.append(s); });
    h.replaceChildren(real, show);
    io.observe(show);
  });

  const strip = document.querySelector<HTMLElement>('.marquee-content'), wall = document.getElementById('art-track');
  if (!strip && !wall) return;
  let y = scrollY, x = 0, v = 0, w = 0, raf = 0;
  const viewport = wall?.parentElement;
  const tick = () => {
    raf = 0;
    v *= 0.9; w *= 0.86;
    if (Math.abs(v) < 0.05) v = 0;
    if (Math.abs(w) < 0.05) w = 0;
    if (strip) {
      const run = strip.getAnimations()[0];
      if (run) run.playbackRate = 1 + Math.min(9, Math.abs(v) * 0.22);
      strip.style.transform = ''; strip.parentElement!.style.transform = v ? `skewX(${Math.max(-14, Math.min(14, -v * 0.35)).toFixed(2)}deg)` : '';
    }
    if (wall) wall.style.transform = w ? `skewX(${Math.max(-7, Math.min(7, -w * 0.16)).toFixed(2)}deg)` : '';
    if (v || w) raf = requestAnimationFrame(tick);
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
  addEventListener('scroll', () => { v += (scrollY - y) * 0.12; y = scrollY; go(); }, { passive: true });
  viewport?.addEventListener('scroll', () => { w += (viewport.scrollLeft - x) * 0.2; x = viewport.scrollLeft; go(); }, { passive: true });
}
