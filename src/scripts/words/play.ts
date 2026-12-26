// ── Playing a word ─────────────────────────────────────────────────────────
// Loaded the first time a word stands on the shelf. Each scene is one file in scenes/, named after
// its word; delete the file and the word simply drops its letters.
import type { Name } from '../hero-letters';
import type { Word } from './shelf';
import { sound } from './sound';
import { Stage, type Scene } from './stage';

const scenes = import.meta.glob<{ default: () => Scene }>('./scenes/*.ts');
let next: { word: Word; it: Promise<{ stage: Stage; scene: Scene } | null> } | null = null;

/** Get a word's scene and sound ready while the line under it fills. */
export function ready(word: Word) {
  if (next?.word === word) return next.it;
  const old = next;
  void old?.it.then((n) => n?.stage.close());
  const load = scenes[`./scenes/${word.toLowerCase()}.ts`];
  const it = (async () => {
    if (!load) return null;
    const scene = (await load()).default(), stage = new Stage();
    scene.build(stage);
    stage.warm();
    void sound.load(scene.sound ?? word.toLowerCase()); void scene.load?.();
    return { stage, scene };
  })().catch((e) => { console.warn('scene', word, e); return null; });
  next = { word, it };
  return it;
}

export async function play(word: Word, name: Name) {
  const set = await ready(word); next = null;
  if (!set) return;
  let { stage, scene } = set;
  // The window changed between arming and playing.
  if (stage.W !== innerWidth || stage.H !== innerHeight) { stage.close(); ({ stage, scene } = (await ready(word))!); next = null; }
  const track = scene.sound ?? word.toLowerCase();
  // A slow line does not hold the picture up: a moment for the sound, a little longer for rendered pictures.
  const most = (p: Promise<unknown> | undefined, ms: number) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  await Promise.all([most(sound.load(track), 1500), most(scene.load?.(), 3500)]);
  let hush: (fade?: number) => void = () => {};
  try {
    stage.open(name);
    scene.start?.(stage);
    await new Promise<void>((done, fail) => {
      const y0 = scrollY;
      let t0 = 0, last = 0, out = 0, raf = 0;
      const stop = () => { cancelAnimationFrame(raf); removeEventListener('keydown', esc); removeEventListener('visibilitychange', hide); removeEventListener('scroll', gone); };
      // Leaving early (Esc, scrolling on, another tab) fades the scene out instead of trapping anyone.
      const leave = () => { if (out) return; out = performance.now(); hush(0.2); for (const c of [stage.cv, stage.top]) c.style.opacity = '0'; };
      const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
      const hide = () => { if (document.hidden) { stop(); hush(0.05); done(); } };
      const gone = () => { if (!scene.scrolls && Math.abs(scrollY - y0) > 60) leave(); };
      const tick = (now: number) => {
        if (!t0) { t0 = last = now; hush = sound.play(track, 0.9); }
        const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (t >= scene.length || (out && now - out > 260)) { stop(); done(); return; }
        try { scene.frame(stage, t, dt); } catch (e) { stop(); fail(e); return; }
        raf = requestAnimationFrame(tick);
      };
      addEventListener('keydown', esc); addEventListener('visibilitychange', hide); addEventListener('scroll', gone, { passive: true });
      raf = requestAnimationFrame(tick);
    });
  } finally {
    try { scene.end?.(stage); } finally { stage.close(); }
  }
}
