import type { SamplerPad } from '../types/dj';

export const DEFAULT_SAMPLER_SPECS = [
  { id: 0, name: 'Airhorn Blast', shortLabel: 'HORN', color: '#ef4444' },
  { id: 1, name: 'Dub Siren', shortLabel: 'SIREN', color: '#f59e0b' },
  { id: 2, name: 'Laser Zap', shortLabel: 'LASER', color: '#06b6d4' },
  { id: 3, name: 'Vinyl Scratch', shortLabel: 'SCRATCH', color: '#ec4899' },
  { id: 4, name: '808 Sub Drop', shortLabel: '808 SUB', color: '#8b5cf6' },
  { id: 5, name: 'Club Clap', shortLabel: 'CLAP', color: '#10b981' },
  { id: 6, name: 'Snare Roll', shortLabel: 'ROLL', color: '#3b82f6' },
  { id: 7, name: 'White Riser', shortLabel: 'RISER', color: '#f97316' },
];

export function createDefaultSamplerBuffers(ctx: BaseAudioContext): SamplerPad[] {
  const sr = ctx.sampleRate;

  const makeBuffer = (dur: number, fn: (t: number, i: number, sr: number) => [number, number]): AudioBuffer => {
    const len = Math.floor(dur * sr);
    const buf = ctx.createBuffer(2, len, sr);
    const l = buf.getChannelData(0);
    const r = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      const [sl, srVal] = fn(i / sr, i, sr);
      l[i] = Math.tanh(sl);
      r[i] = Math.tanh(srVal);
    }
    return buf;
  };

  // 0: Classic Reggae/Club Airhorn
  const horn = makeBuffer(0.75, (t) => {
    const env = Math.min(1, t / 0.015) * Math.min(1, (0.75 - t) / 0.08);
    const f1 = 440 + Math.sin(t * 24) * 4;
    const f2 = 554.37;
    const f3 = 659.25;
    const saw = (f: number) => ((t * f) % 1) * 2 - 1;
    const s = (saw(f1) * 0.4 + saw(f2) * 0.35 + saw(f3) * 0.3) * env * 0.65;
    return [s, s];
  });

  // 1: Dub Siren
  const siren = makeBuffer(1.2, (t) => {
    const env = Math.min(1, t / 0.02) * Math.min(1, (1.2 - t) / 0.12);
    const lfo = Math.sin(t * Math.PI * 6);
    const freq = 620 + lfo * 340;
    const phase = t * freq;
    const sq = Math.sin(2 * Math.PI * phase) > 0 ? 0.5 : -0.5;
    const s = sq * env * 0.5;
    return [s * (0.7 + 0.3 * lfo), s * (0.7 - 0.3 * lfo)];
  });

  // 2: Laser Zap
  const laser = makeBuffer(0.45, (t) => {
    const env = Math.exp(-t * 8.5);
    const freq = 2400 * Math.exp(-t * 9.5) + 110;
    const s = Math.sin(2 * Math.PI * freq * t * 0.35) * env * 0.7;
    return [s, s];
  });

  // 3: Vinyl Scratch Chirp
  const scratch = makeBuffer(0.42, (t) => {
    const env = Math.min(1, t / 0.01) * Math.min(1, (0.42 - t) / 0.04);
    const speed = Math.sin(t * Math.PI * 9.5);
    const carrier = Math.sin(2 * Math.PI * (280 * Math.abs(speed) + 120) * t);
    const grit = Math.sin(2 * Math.PI * 880 * t * speed) * 0.4;
    const s = (carrier * 0.6 + grit) * env * 0.75;
    return [s, s];
  });

  // 4: 808 Sub Drop
  const sub808 = makeBuffer(1.1, (t) => {
    const env = Math.exp(-t * 2.8);
    const freq = 140 * Math.exp(-t * 14) + 38;
    const s = Math.sin(2 * Math.PI * freq * t) * env * 0.9;
    return [s, s];
  });

  // 5: Punchy Club Clap
  let seed = 918273;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  const clap = makeBuffer(0.32, (t) => {
    const burst = t < 0.045 ? Math.abs(Math.sin(t * 290)) : 1;
    const env = Math.exp(-t * 14) * burst;
    const n1 = rnd();
    const n2 = rnd();
    return [n1 * env * 0.75, n2 * env * 0.75];
  });

  // 6: Rapid Snare Roll (8 hits accelerating)
  const roll = makeBuffer(0.8, (t) => {
    const hitRate = 10 + t * 14;
    const localT = (t * hitRate) % 1;
    const hitEnv = Math.exp(-localT * 7);
    const masterEnv = Math.min(1, t / 0.05) * Math.min(1, (0.8 - t) / 0.05);
    const tone = Math.sin(2 * Math.PI * 210 * t) * 0.35;
    const s = (rnd() * 0.65 + tone) * hitEnv * masterEnv * 0.75;
    return [s, s];
  });

  // 7: Noise Sweep Riser
  const riser = makeBuffer(1.6, (t) => {
    const progress = t / 1.6;
    const env = Math.pow(progress, 1.5) * Math.min(1, (1.6 - t) / 0.05);
    const sweepTone = Math.sin(2 * Math.PI * (200 + progress * 1800) * t) * 0.25;
    const s = (rnd() * 0.5 + sweepTone) * env * 0.7;
    return [s * 0.9, s * 1.1];
  });

  const buffers = [horn, siren, laser, scratch, sub808, clap, roll, riser];

  return DEFAULT_SAMPLER_SPECS.map((spec, idx) => ({
    ...spec,
    volume: 0.85,
    loop: false,
    isPlaying: false,
    isCustom: false,
    buffer: buffers[idx],
  }));
}
