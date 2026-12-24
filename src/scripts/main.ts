// Site-wide client entry, bundled by Astro and loaded once per page.
// Everything here is progressive enhancement: the page is fully usable
// without it.
import { initAsciiFluid } from './ascii-fluid';
import { initCounters } from './counters';
import { initLively } from './lively';
import { initReveal } from './reveal';

function boot() {
  initReveal();
  initLively();
  initCounters();
  initAsciiFluid();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
