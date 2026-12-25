// ── Sound ──────────────────────────────────────────────────────────────────
// One AudioContext, opened inside a press or a key so browsers allow it. Files are fetched when
// they are first needed; nothing loads for a visitor who never touches the name. A sound that
// fails to load is silence, never an error.
type Ctx = AudioContext;
let ctx: Ctx | null = null, out: GainNode | null = null, off = false;
const files = new Map<string, Promise<AudioBuffer | null>>();

export const sound = {
  get muted() { return off; },
  set muted(v: boolean) { off = v; if (out && ctx) out.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.03); },
  /** Call from a press or key handler. */
  wake() {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = off ? 0 : 1; out.connect(ctx.destination);
      void sound.load('set'); void sound.load('tick');
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  },
  load(name: string) {
    let f = files.get(name);
    if (!f) {
      f = !ctx ? Promise.resolve(null) : fetch(`/sounds/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => ctx!.decodeAudioData(b)).catch(() => null);
      if (ctx) files.set(name, f);
    }
    return f;
  },
  /** Plays once it is loaded; `late` seconds are skipped so a slow file still lines up with the picture. */
  play(name: string, gain = 1, rate = 1): (fade?: number) => void {
    const asked = performance.now();
    let src: AudioBufferSourceNode | null = null, g: GainNode | null = null, over = false;
    void sound.load(name).then((buf) => {
      if (!buf || !ctx || !out || over || ctx.state !== 'running') return;
      const late = (performance.now() - asked) / 1000;
      if (late >= buf.duration) return;
      src = ctx.createBufferSource(); g = ctx.createGain();
      src.buffer = buf; src.playbackRate.value = rate; g.gain.value = gain;
      src.connect(g).connect(out); src.start(0, late > 0.03 ? late : 0);
    });
    return (fade = 0.25) => { over = true; if (src && g && ctx) { g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); src.stop(ctx.currentTime + fade * 2); } };
  },
};
