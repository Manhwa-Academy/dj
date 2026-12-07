import type { Track } from '../types/dj';
import { extractWaveformPeaks } from './bpmDetector';

export interface DemoTrackSpec {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  genre: string;
  color: string;
  bars: number;
  style: 'deep_house' | 'techno' | 'funk_house' | 'trance' | 'dnb' | 'trap';
}

export const DEMO_TRACK_SPECS: DemoTrackSpec[] = [
  {
    id: 'demo-1',
    title: 'Neon Horizon',
    artist: 'DDJ Studio Originals',
    bpm: 124,
    musicalKey: '8A (Am)',
    genre: 'Deep House',
    color: '#06b6d4',
    bars: 24,
    style: 'deep_house',
  },
  {
    id: 'demo-2',
    title: 'Cybernetic Pulse',
    artist: 'Klangwerk 909',
    bpm: 130,
    musicalKey: '5A (Cm)',
    genre: 'Peak Time Techno',
    color: '#ec4899',
    bars: 24,
    style: 'techno',
  },
  {
    id: 'demo-3',
    title: 'Midnight Groove',
    artist: 'Velvet Disco',
    bpm: 120,
    musicalKey: '10A (Bm)',
    genre: 'Funky House',
    color: '#f59e0b',
    bars: 24,
    style: 'funk_house',
  },
  {
    id: 'demo-4',
    title: 'Solaris Uplift',
    artist: 'Aura & Nova',
    bpm: 136,
    musicalKey: '9A (Em)',
    genre: 'Melodic Trance',
    color: '#8b5cf6',
    bars: 28,
    style: 'trance',
  },
  {
    id: 'demo-5',
    title: 'Hyperdrive 170',
    artist: 'SubZero Breaks',
    bpm: 170,
    musicalKey: '7A (Dm)',
    genre: 'Drum & Bass',
    color: '#10b981',
    bars: 32,
    style: 'dnb',
  },
  {
    id: 'demo-6',
    title: '808 Royalty',
    artist: 'Southside Lab',
    bpm: 140,
    musicalKey: '6A (Gm)',
    genre: 'Trap / Bass',
    color: '#f43f5e',
    bars: 24,
    style: 'trap',
  },
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a high-energy, beat-grid-accurate stereo AudioBuffer for a demo track.
 * Exact downbeat starts at sample 0 so beat-grids & auto-sync lock cleanly.
 */
export function synthesizeDemoTrack(
  ctx: BaseAudioContext,
  spec: DemoTrackSpec
): Track {
  const sampleRate = ctx.sampleRate;
  const beatDur = 60 / spec.bpm;
  const totalBeats = spec.bars * 4;
  const duration = totalBeats * beatDur;
  const length = Math.floor(duration * sampleRate);

  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const stepDur = beatDur / 4; // 16th note duration
  const totalSteps = totalBeats * 4;

  // Pseudo-random deterministic noise for crisp hi-hats & snares
  let noiseSeed = spec.id.charCodeAt(spec.id.length - 1) * 1337;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0xffffffff) * 2 - 1;
  };

  // Helper to mix a percussive hit into L/R
  const addKick = (startSample: number, punchFreq: number, subFreq: number, decaySec: number, gain: number) => {
    const len = Math.min(length - startSample, Math.floor(decaySec * sampleRate));
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (6.5 / decaySec));
      const freq = subFreq + (punchFreq - subFreq) * Math.exp(-t * 42);
      phase += (2 * Math.PI * freq) / sampleRate;
      const click = t < 0.004 ? Math.sin(t * 2400) * (1 - t / 0.004) * 0.35 : 0;
      const sample = (Math.tanh(Math.sin(phase) * 1.45) + click) * env * gain;
      left[startSample + i] += sample;
      right[startSample + i] += sample;
    }
  };

  const addSnareClap = (startSample: number, gain: number, isClap: boolean) => {
    const decay = isClap ? 0.19 : 0.16;
    const len = Math.min(length - startSample, Math.floor(decay * sampleRate));
    let tonePhase = 0;
    let hpPrev = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (isClap ? 18 : 22));
      const n = nextNoise();
      const hp = n - hpPrev * 0.65;
      hpPrev = n;
      tonePhase += (2 * Math.PI * 195 * Math.exp(-t * 14)) / sampleRate;
      const body = isClap ? 0 : Math.sin(tonePhase) * Math.exp(-t * 32) * 0.55;
      const clapBurst = isClap && t < 0.03 ? Math.abs(Math.sin(t * 320)) : 1;
      const sigL = (hp * env * clapBurst * 0.7 + body) * gain;
      const sigR = (nextNoise() * 0.45 * env * clapBurst + sigL * 0.7) * gain;
      left[startSample + i] += sigL;
      right[startSample + i] += sigR;
    }
  };

  const addHat = (startSample: number, open: boolean, gain: number) => {
    const decay = open ? 0.24 : 0.055;
    const len = Math.min(length - startSample, Math.floor(decay * sampleRate));
    let prev1 = 0;
    let prev2 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (open ? 12 : 52));
      const n = nextNoise();
      // 2-pole simple high-pass shimmer
      const hp1 = n - prev1 * 0.85;
      prev1 = n;
      const hp2 = hp1 - prev2 * 0.8;
      prev2 = hp1;
      const s = hp2 * env * gain;
      left[startSample + i] += s * 0.95;
      right[startSample + i] += s * 1.05;
    }
  };

  const addBassNote = (startSample: number, noteDur: number, midi: number, gain: number, gritty = false) => {
    const len = Math.min(length - startSample, Math.floor(noteDur * sampleRate));
    const freq = midiToHz(midi);
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.006);
      const release = Math.min(1, (len - i) / (0.02 * sampleRate));
      const env = attack * release * Math.exp(-t * 2.2);
      phase += freq / sampleRate;
      const saw = ((phase % 1) * 2 - 1);
      const sub = Math.sin(2 * Math.PI * (phase % 1));
      const cutoff = 0.09 + 0.22 * Math.exp(-t * 10);
      lp += cutoff * (saw - lp);
      const raw = gritty ? Math.tanh((lp * 1.6 + sub * 0.8) * 1.6) : lp * 0.8 + sub * 0.65;
      const s = raw * env * gain;
      left[startSample + i] += s;
      right[startSample + i] += s;
    }
  };

  const addChordLead = (
    startSample: number,
    noteDur: number,
    midis: number[],
    gain: number,
    brightness = 0.25
  ) => {
    const len = Math.min(length - startSample, Math.floor(noteDur * sampleRate));
    const phases = midis.map(() => 0);
    const phasesDetune = midis.map(() => 0);
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.012);
      const release = Math.min(1, (len - i) / (0.04 * sampleRate));
      const env = attack * release * Math.exp(-t * 2.8);
      let sumL = 0;
      let sumR = 0;
      for (let m = 0; m < midis.length; m++) {
        const f = midiToHz(midis[m]);
        phases[m] += f / sampleRate;
        phasesDetune[m] += (f * 1.006) / sampleRate;
        const oscA = (phases[m] % 1) * 2 - 1;
        const oscB = (phasesDetune[m] % 1) * 2 - 1;
        sumL += oscA * 0.7 + oscB * 0.3;
        sumR += oscB * 0.7 + oscA * 0.3;
      }
      const norm = 1 / Math.max(1, midis.length);
      const cut = brightness * (0.35 + 0.65 * Math.exp(-t * 6));
      lpL += cut * (sumL * norm - lpL);
      lpR += cut * (sumR * norm - lpR);
      left[startSample + i] += lpL * env * gain;
      right[startSample + i] += lpR * env * gain;
    }
  };

  // Musical progressions per track style
  const scaleRoot =
    spec.style === 'deep_house' ? 45 : // A2
    spec.style === 'techno' ? 36 :     // C2
    spec.style === 'funk_house' ? 47 : // B2
    spec.style === 'trance' ? 40 :     // E2
    spec.style === 'dnb' ? 38 :        // D2
    43;                                // G2 (Trap)

  const bassProg = [0, 0, 3, 5, 0, 0, 7, 5]; // minor intervals per 2 beats
  const chordProg = [
    [0, 3, 7, 10],
    [3, 7, 10, 14],
    [5, 8, 12, 15],
    [7, 10, 14, 17],
  ];

  for (let step = 0; step < totalSteps; step++) {
    const bar = Math.floor(step / 16);
    const stepInBar = step % 16;
    const startSample = Math.floor(step * stepDur * sampleRate);

    // Arrangement sections (intro -> build -> drop -> breakdown -> climax)
    const isIntro = bar < 4;
    const isBreakdown = bar >= 12 && bar < 16;
    const isClimax = bar >= 16;

    const rootMidi = scaleRoot + bassProg[Math.floor(step / 8) % bassProg.length];
    const chord = chordProg[Math.floor(bar / 2) % chordProg.length].map((n) => n + scaleRoot + 12);

    if (spec.style === 'deep_house' || spec.style === 'funk_house') {
      // 4-on-the-floor kick
      if (stepInBar % 4 === 0 && !isBreakdown) {
        addKick(startSample, 135, 48, 0.28, 0.68);
      }
      // Clap on 2 and 4
      if ((stepInBar === 4 || stepInBar === 12) && !isIntro && !isBreakdown) {
        addSnareClap(startSample, 0.42, true);
      }
      // Offbeat open hat + 16th shaker
      if (stepInBar % 4 === 2) {
        addHat(startSample, true, 0.24);
      } else if (stepInBar % 2 === 1) {
        addHat(startSample, false, 0.14);
      }
      // Syncopated groovy bassline
      if (!isBreakdown && (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14)) {
        const oct = stepInBar === 14 ? 12 : 0;
        addBassNote(startSample, stepDur * 2.2, rootMidi + oct, 0.46, spec.style === 'funk_house');
      }
      // Lush chord stabs
      if (stepInBar === 0 || stepInBar === 6 || (isClimax && stepInBar === 11)) {
        addChordLead(startSample, stepDur * 3.5, chord, isBreakdown ? 0.34 : 0.28, 0.26);
      }
    } else if (spec.style === 'techno') {
      if (stepInBar % 4 === 0 && !isBreakdown) {
        addKick(startSample, 165, 46, 0.32, 0.78);
      }
      if ((stepInBar === 4 || stepInBar === 12) && !isIntro) {
        addSnareClap(startSample, 0.46, false);
      }
      if (stepInBar % 4 === 2) {
        addHat(startSample, true, 0.26);
      } else {
        addHat(startSample, false, 0.12);
      }
      // Rolling 16th rumble bass
      if (!isBreakdown && stepInBar % 4 !== 0) {
        addBassNote(startSample, stepDur * 0.9, rootMidi - (stepInBar % 2 === 0 ? 0 : 12), 0.44, true);
      }
      // Acid/Rave synth stabs
      if (stepInBar % 3 === 0 && (isClimax || !isIntro)) {
        const arpNote = chord[step % chord.length] + 12;
        addChordLead(startSample, stepDur * 1.4, [arpNote, arpNote + 7], 0.26, 0.48);
      }
    } else if (spec.style === 'trance') {
      if (stepInBar % 4 === 0 && !isBreakdown) {
        addKick(startSample, 150, 50, 0.26, 0.7);
      }
      if ((stepInBar === 4 || stepInBar === 12) && !isBreakdown) {
        addSnareClap(startSample, 0.38, true);
      }
      if (stepInBar % 4 === 2) {
        addHat(startSample, true, 0.22);
      } else if (stepInBar % 2 === 0) {
        addHat(startSample, false, 0.11);
      }
      // Offbeat driving trance bass
      if (!isBreakdown && stepInBar % 2 === 1) {
        addBassNote(startSample, stepDur * 1.5, rootMidi, 0.44, false);
      }
      // Uplifting 16th arpeggio
      const arpNote = chord[step % chord.length] + (stepInBar >= 8 ? 12 : 0);
      addChordLead(startSample, stepDur * 1.8, [arpNote, arpNote + 12], isBreakdown ? 0.35 : 0.28, 0.55);
    } else if (spec.style === 'dnb') {
      // Classic fast two-step breakbeat
      if ((stepInBar === 0 || stepInBar === 10) && !isBreakdown) {
        addKick(startSample, 160, 52, 0.22, 0.74);
      }
      if ((stepInBar === 4 || stepInBar === 12) && !isBreakdown) {
        addSnareClap(startSample, 0.52, false);
      }
      if (stepInBar % 2 === 0) {
        addHat(startSample, stepInBar % 8 === 6, 0.2);
      }
      if (!isBreakdown && (stepInBar === 0 || stepInBar === 6 || stepInBar === 10)) {
        addBassNote(startSample, stepDur * 4, rootMidi, 0.52, true);
      }
      if (stepInBar === 0 || (isClimax && stepInBar === 8)) {
        addChordLead(startSample, stepDur * 6, chord, 0.24, 0.32);
      }
    } else {
      // Trap 140 BPM half-time groove
      if ((stepInBar === 0 || stepInBar === 6 || stepInBar === 11) && !isBreakdown) {
        addKick(startSample, 130, 40, 0.42, 0.75);
        addBassNote(startSample, stepDur * 4.5, rootMidi, 0.52, true);
      }
      if (stepInBar === 8 && !isBreakdown) {
        addSnareClap(startSample, 0.55, true);
      }
      // Rapid trap hi-hat rolls
      if (stepInBar % 2 === 0 || (bar % 2 === 1 && stepInBar >= 12)) {
        addHat(startSample, false, 0.2);
      }
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 12) {
        const bell = chord[step % chord.length] + 12;
        addChordLead(startSample, stepDur * 2.5, [bell, bell + 7], 0.26, 0.45);
      }
    }
  }

  // Soft-clip master limiter pass so demo tracks never clip harshly
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * 0.85);
    right[i] = Math.tanh(right[i] * 0.85);
  }

  const { peaks, lowPeaks, highPeaks } = extractWaveformPeaks(buffer, 1600);

  return {
    id: spec.id,
    title: spec.title,
    artist: spec.artist,
    bpm: spec.bpm,
    musicalKey: spec.musicalKey,
    genre: spec.genre,
    duration,
    color: spec.color,
    isDemo: true,
    demoPattern: spec.style,
    buffer,
    peaks,
    lowPeaks,
    highPeaks,
  };
}
