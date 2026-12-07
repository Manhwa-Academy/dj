export type DeckId = 'A' | 'B';

export type PadMode = 'HOT_CUE' | 'AUTO_LOOP' | 'BEAT_JUMP' | 'PAD_FX';

export type CrossfaderCurve = 'SMOOTH' | 'LINEAR' | 'CUT';

export type FxType =
  | 'ECHO'
  | 'REVERB'
  | 'FLANGER'
  | 'BITCRUSHER'
  | 'SLICER'
  | 'FILTER';

export type FxTarget = 'A' | 'B' | 'MASTER';

export type StemId = 'vocals' | 'drums' | 'bass' | 'other';

export type StemEngineMode = 'SPECTRAL_HPSS' | 'DEMUCS_SERVER';

export interface StemBuffers {
  vocals: AudioBuffer;
  drums: AudioBuffer;
  bass: AudioBuffer;
  other: AudioBuffer;
}

export interface StemChannelControl {
  volume: number; // 0..1.2
  muted: boolean;
  solo: boolean;
}

export interface DeckStemState {
  ready: boolean;
  isSeparating: boolean;
  progress: number; // 0..100
  engineUsed: StemEngineMode | null;
  error: string | null;
  buffers: StemBuffers | null;
  channels: Record<StemId, StemChannelControl>;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  genre: string;
  duration: number;
  color: string;
  isDemo?: boolean;
  demoPattern?: string;
  buffer?: AudioBuffer;
  peaks?: Float32Array;
  lowPeaks?: Float32Array;
  highPeaks?: Float32Array;
  fileUrl?: string;
}

export interface CuePoint {
  index: number;
  time: number | null;
  color: string;
  label: string;
}

export interface LoopState {
  active: boolean;
  start: number;
  end: number;
  beats: number | null;
}

export interface DeckState {
  id: DeckId;
  track: Track | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  baseBpm: number;
  pitchPercent: number; // e.g., -8 to +8 (or up to +/-50)
  pitchRange: 8 | 16 | 50;
  effectiveBpm: number;
  cuePoint: number; // main CUE button position
  hotCues: CuePoint[];
  loop: LoopState;
  padMode: PadMode;
  vinylMode: boolean;
  slipMode: boolean;
  slipTime: number;
  quantize: boolean;
  keyLock: boolean;
  syncActive: boolean;
  isScratching: boolean;
  nudgeOffset: number;
  platterAngle: number;
  activePadFx: number | null;
  stems: DeckStemState;
}

export interface ChannelMixerState {
  gain: number; // 0..2 (1 = unity)
  eqHigh: number; // -24..+12 dB
  eqMid: number; // -24..+12 dB
  eqLow: number; // -24..+12 dB
  killHigh: boolean;
  killMid: boolean;
  killLow: boolean;
  filter: number; // -1 (LPF) .. 0 (OFF) .. +1 (HPF)
  fader: number; // 0..1
  cuePfl: boolean;
  vuLeft: number; // 0..1
  vuRight: number; // 0..1
}

export interface MixerState {
  A: ChannelMixerState;
  B: ChannelMixerState;
  crossfader: number; // -1 (Deck A) .. 0 (Center) .. +1 (Deck B)
  crossfaderCurve: CrossfaderCurve;
  crossfaderReverse: boolean;
  masterVolume: number; // 0..1.5
  cueMix: number; // 0 (Cue) .. 1 (Master)
  cueVolume: number; // 0..1
  masterVuLeft: number;
  masterVuRight: number;
}

export interface FxUnitState {
  id: 1 | 2;
  enabled: boolean;
  type: FxType;
  target: FxTarget;
  mix: number; // 0..1
  param: number; // 0..1 (beat division / depth)
  beatDivIndex: number; // index into [0.25, 0.5, 0.75, 1, 2]
}

export interface SamplerPad {
  id: number;
  name: string;
  shortLabel: string;
  color: string;
  volume: number;
  loop: boolean;
  isPlaying: boolean;
  isCustom: boolean;
  buffer: AudioBuffer | null;
}
