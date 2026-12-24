import { create } from 'zustand';

/** Quiet pieces played live by the browser: soft piano and strings, so there is nothing to download and no one's rights to break. */
export const TUNES = {
  evening: { name: 'Кешкі саз', beat: 0.62, root: 57, chords: [[0, 7, 12, 16], [-4, 3, 8, 12], [-9, 3, 7, 12], [-2, 5, 10, 14]], scale: [12, 14, 16, 19, 21, 24, 26], seed: 7 },
  heart: { name: 'Жүрек ырғағы', beat: 0.57, root: 53, chords: [[0, 7, 12, 16], [-5, 2, 7, 11], [-3, 4, 9, 12], [-7, 0, 5, 9]], scale: [12, 14, 16, 17, 19, 23, 24], seed: 19 },
  stars: { name: 'Жұлдыздар', beat: 0.84, root: 50, chords: [[0, 7, 11, 16], [-3, 4, 7, 12], [-7, 5, 9, 12], [-5, 2, 9, 14]], scale: [12, 16, 18, 19, 21, 23, 28], seed: 31 },
} as const;
export type Tune = keyof typeof TUNES;

interface State { on: boolean; tune: Tune; volume: number }
const saved = (() => { try { return JSON.parse(localStorage.getItem('ou_music') ?? '{}') as Partial<State>; } catch { return {}; } })();
export const useMusic = create<State>(() => ({
  on: saved.on ?? false,
  tune: saved.tune && saved.tune in TUNES ? saved.tune : 'evening',
  volume: typeof saved.volume === 'number' ? Math.min(1, Math.max(0, saved.volume)) : 0.6,
}));

let sound: { ctx: AudioContext; out: GainNode; room: ConvolverNode; dry: GainNode } | null = null;
let timer = 0, next = 0, step = 0;

function open() {
  if (sound) return sound;
  const ctx = new AudioContext(), out = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
  const n = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  room.buffer = ir; wet.gain.value = 0.32; out.gain.value = 0;
  dry.connect(out); room.connect(wet).connect(out);
  const limit = ctx.createDynamicsCompressor();
  out.connect(limit).connect(ctx.destination);
  return (sound = { ctx, out, room, dry });
}

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

function piano(note: number, at: number, loud: number) {
  const { ctx, dry, room } = open(), f = hz(note), g = ctx.createGain(), soft = ctx.createBiquadFilter(), long = 4.5 - (note - 45) * 0.04;
  soft.type = 'lowpass'; soft.frequency.setValueAtTime(f * 5 + 500, at); soft.frequency.exponentialRampToValueAtTime(f * 1.6 + 120, at + long * 0.6);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.012); g.gain.exponentialRampToValueAtTime(loud * 0.3, at + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
  [[1, 1], [2.001, 0.42], [3.004, 0.16], [4.01, 0.07]].forEach(([k, v]) => {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.frequency.value = f * k!; o.detune.value = (Math.random() - 0.5) * 5; a.gain.value = v!; o.connect(a).connect(soft); o.start(at); o.stop(at + long + 0.05);
  });
  soft.connect(g); g.connect(dry); g.connect(room);
}

function strings(note: number, at: number, long: number) {
  const { ctx, dry, room } = open(), g = ctx.createGain(), soft = ctx.createBiquadFilter();
  soft.type = 'lowpass'; soft.frequency.value = 760;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.02, at + long * 0.4); g.gain.linearRampToValueAtTime(0, at + long * 1.3);
  for (const cents of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(note); o.detune.value = cents; o.connect(soft); o.start(at); o.stop(at + long * 1.35); }
  soft.connect(g); g.connect(dry); g.connect(room);
}

/** Repeatable chance: the same bar always sounds the same, so a tune has a melody one can remember. */
const chance = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

function play() {
  const { ctx } = open(), t = TUNES[useMusic.getState().tune];
  while (next < ctx.currentTime + 1.2) {
    const bar = Math.floor(step / 8), i = step % 8, chord = t.chords[bar % 4]!, at = next + (Math.random() - 0.5) * 0.012;
    if (i === 0) { piano(t.root + chord[0]! - 12, at, 0.17); for (const n of chord.slice(1, 3)) strings(t.root + n, at, t.beat * 8); }
    else if (i % 2 === 0 || chance(bar % 8, i) > 0.62) piano(t.root + chord[1 + ((i + bar) % 3)]!, at, 0.07);
    const phrase = bar % 8;
    if ((i === 0 && phrase % 4 !== 3) || (chance(phrase + t.seed, i) > 0.66 && phrase % 4 !== 3)) {
      const pick = Math.floor(chance(t.seed + phrase, i + 40) * t.scale.length);
      piano(t.root + t.scale[pick]!, at + 0.01, 0.12 + chance(i, bar) * 0.05);
    }
    step++; next += t.beat / 1;
  }
}

let hushed = false;
/** Silence while a film is playing. */
export function hush(now: boolean): void { if (now !== hushed) { hushed = now; follow(); } }

function follow() {
  const { volume } = useMusic.getState(), on = useMusic.getState().on && !hushed;
  try { localStorage.setItem('ou_music', JSON.stringify(useMusic.getState())); } catch { /* only for this visit */ }
  if (!on) {
    if (sound) { sound.out.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.25); const s = sound; setTimeout(() => { if (!useMusic.getState().on || hushed) s.ctx.suspend(); }, 1200); }
    clearInterval(timer); timer = 0;
    return;
  }
  const { ctx, out } = open();
  ctx.resume();
  out.gain.setTargetAtTime(volume * volume * 1.6, ctx.currentTime, 0.4);
  if (!timer) { next = Math.max(next, ctx.currentTime + 0.1); play(); timer = window.setInterval(play, 400); }
}

let tune = useMusic.getState().tune;
useMusic.subscribe((s) => { if (s.tune !== tune) { tune = s.tune; step = 0; } follow(); });

/** Browsers allow sound only after the first touch or key, so remembered music starts there. */
export function startMusic(): () => void {
  const go = () => { stop(); if (useMusic.getState().on) follow(); };
  const stop = () => { removeEventListener('pointerdown', go); removeEventListener('keydown', go); };
  addEventListener('pointerdown', go); addEventListener('keydown', go);
  return stop;
}
