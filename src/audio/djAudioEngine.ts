import type {
  ChannelMixerState,
  CrossfaderCurve,
  DeckId,
  DeckState,
  DeckStemState,
  FxUnitState,
  MixerState,
  SamplerPad,
  StemChannelControl,
  StemEngineMode,
  StemId,
  Track,
} from '../types/dj';
import { BEAT_DIVISIONS, DjFxProcessor } from './fxEngine';
import { createDefaultSamplerBuffers } from './samplerEngine';
import { DEMO_TRACK_SPECS, synthesizeDemoTrack } from './demoTracks';
import { detectBpm, extractWaveformPeaks } from './bpmDetector';
import { separateStemsDemucs, separateStemsSpectral } from './stemSeparator';

const STEM_IDS: StemId[] = ['vocals', 'drums', 'bass', 'other'];

function createInitialStemState(): DeckStemState {
  return {
    ready: false,
    isSeparating: false,
    progress: 0,
    engineUsed: null,
    error: null,
    buffers: null,
    channels: {
      vocals: { volume: 1, muted: false, solo: false },
      drums: { volume: 1, muted: false, solo: false },
      bass: { volume: 1, muted: false, solo: false },
      other: { volume: 1, muted: false, solo: false },
    },
  };
}

const HOT_CUE_COLORS = [
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#22c55e', // Green
  '#06b6d4', // Cyan
  '#3b82f6', // Blue
  '#8b5cf6', // Purple
  '#ec4899', // Pink
];

function createInitialDeck(id: DeckId): DeckState {
  return {
    id,
    track: null,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    baseBpm: 124,
    pitchPercent: 0,
    pitchRange: 8,
    effectiveBpm: 124,
    cuePoint: 0,
    hotCues: Array.from({ length: 8 }, (_, index) => ({
      index,
      time: null,
      color: HOT_CUE_COLORS[index],
      label: `${index + 1}`,
    })),
    loop: {
      active: false,
      start: 0,
      end: 0,
      beats: null,
    },
    padMode: 'HOT_CUE',
    vinylMode: true,
    slipMode: false,
    slipTime: 0,
    quantize: true,
    keyLock: false,
    syncActive: false,
    isScratching: false,
    nudgeOffset: 0,
    platterAngle: 0,
    activePadFx: null,
    stems: createInitialStemState(),
  };
}

function createInitialChannel(): ChannelMixerState {
  return {
    gain: 1,
    eqHigh: 0,
    eqMid: 0,
    eqLow: 0,
    killHigh: false,
    killMid: false,
    killLow: false,
    filter: 0,
    fader: 1,
    cuePfl: false,
    vuLeft: 0,
    vuRight: 0,
  };
}

interface DeckAudioNodes {
  source: AudioBufferSourceNode | null;
  stemSources: Record<StemId, AudioBufferSourceNode | null>;
  stemGains: Record<StemId, GainNode>;
  trimGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  colorFilter: BiquadFilterNode;
  channelGain: GainNode;
  crossfadeGain: GainNode;
  cueGain: GainNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  splitter: ChannelSplitterNode;
  playbackAnchorAudioTime: number;
  playbackAnchorTrackTime: number;
  scratchVelocity: number;
  scratchNode: ScriptProcessorNode | null;
  scratchPositionSamples: number;
  wasPlayingBeforeScratch: boolean;
  wasPlayingBeforeCueHold: boolean;
  prePadFxLoop: { active: boolean; start: number; end: number; beats: number | null } | null;
}

export interface EngineSnapshot {
  decks: Record<DeckId, DeckState>;
  mixer: MixerState;
  fx: Record<1 | 2, FxUnitState>;
  sampler: SamplerPad[];
  samplerMasterVolume: number;
  isRecording: boolean;
  recordingDuration: number;
  autoDj: boolean;
  cueMonitorActive: boolean;
}

function encodeWav(leftChunks: Float32Array[], rightChunks: Float32Array[], sampleRate: number): Blob {
  const totalSamples = leftChunks.reduce((acc, c) => acc + c.length, 0);
  const buffer = new ArrayBuffer(44 + totalSamples * 4);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 4, true);

  let offset = 44;
  for (let c = 0; c < leftChunks.length; c++) {
    const l = leftChunks[c];
    const r = rightChunks[c];
    for (let i = 0; i < l.length; i++) {
      const sL = Math.max(-1, Math.min(1, l[i]));
      const sR = Math.max(-1, Math.min(1, r[i]));
      view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
      view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
      offset += 4;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private deckNodes: Record<DeckId, DeckAudioNodes> | null = null;
  private fxUnits: Record<1 | 2, DjFxProcessor> | null = null;

  private masterBus: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private cueBus: GainNode | null = null;
  private samplerBus: GainNode | null = null;

  private recNode: ScriptProcessorNode | null = null;
  private recLeft: Float32Array[] = [];
  private recRight: Float32Array[] = [];
  private recStartTime = 0;

  private activeSamplerSources = new Map<number, AudioBufferSourceNode>();
  private rafId: number | null = null;
  private lastTickTime = 0;
  private listeners = new Set<() => void>();
  private demoTracksCache: Track[] | null = null;

  public state: EngineSnapshot = {
    decks: {
      A: createInitialDeck('A'),
      B: createInitialDeck('B'),
    },
    mixer: {
      A: createInitialChannel(),
      B: createInitialChannel(),
      crossfader: 0,
      crossfaderCurve: 'SMOOTH',
      crossfaderReverse: false,
      masterVolume: 0.9,
      cueMix: 0.5,
      cueVolume: 0.85,
      masterVuLeft: 0,
      masterVuRight: 0,
    },
    fx: {
      1: {
        id: 1,
        enabled: false,
        type: 'ECHO',
        target: 'A',
        mix: 0.5,
        param: 0.5,
        beatDivIndex: 1,
      },
      2: {
        id: 2,
        enabled: false,
        type: 'REVERB',
        target: 'B',
        mix: 0.45,
        param: 0.55,
        beatDivIndex: 3,
      },
    },
    sampler: [],
    samplerMasterVolume: 0.85,
    isRecording: false,
    recordingDuration: 0,
    autoDj: false,
    cueMonitorActive: false,
  };

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private getOrCreateContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
      this.startLoop();
    }
    return this.ctx;
  }

  public async ensureAudioContext(): Promise<AudioContext> {
    const ctx = this.getOrCreateContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  private buildGraph(ctx: AudioContext) {
    this.masterBus = ctx.createGain();
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.state.mixer.masterVolume;

    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -2;
    this.masterLimiter.knee.value = 6;
    this.masterLimiter.ratio.value = 12;
    this.masterLimiter.attack.value = 0.003;
    this.masterLimiter.release.value = 0.15;

    this.masterSplitter = ctx.createChannelSplitter(2);
    this.masterAnalyserL = ctx.createAnalyser();
    this.masterAnalyserR = ctx.createAnalyser();
    this.masterAnalyserL.fftSize = 256;
    this.masterAnalyserR.fftSize = 256;

    this.cueBus = ctx.createGain();
    this.cueBus.gain.value = 0;

    this.samplerBus = ctx.createGain();
    this.samplerBus.gain.value = this.state.samplerMasterVolume;

    this.fxUnits = {
      1: new DjFxProcessor(ctx),
      2: new DjFxProcessor(ctx),
    };

    const makeDeckNodes = (): DeckAudioNodes => {
      const trimGain = ctx.createGain();
      const stemGains: Record<StemId, GainNode> = {
        vocals: ctx.createGain(),
        drums: ctx.createGain(),
        bass: ctx.createGain(),
        other: ctx.createGain(),
      };
      STEM_IDS.forEach((sid) => {
        stemGains[sid].connect(trimGain);
      });
      const eqLow = ctx.createBiquadFilter();
      eqLow.type = 'lowshelf';
      eqLow.frequency.value = 250;

      const eqMid = ctx.createBiquadFilter();
      eqMid.type = 'peaking';
      eqMid.frequency.value = 1000;
      eqMid.Q.value = 0.75;

      const eqHigh = ctx.createBiquadFilter();
      eqHigh.type = 'highshelf';
      eqHigh.frequency.value = 3800;

      const colorFilter = ctx.createBiquadFilter();
      colorFilter.type = 'lowpass';
      colorFilter.frequency.value = 20000;
      colorFilter.Q.value = 1;

      const channelGain = ctx.createGain();
      const crossfadeGain = ctx.createGain();
      const cueGain = ctx.createGain();
      cueGain.gain.value = 0;

      const splitter = ctx.createChannelSplitter(2);
      const analyserL = ctx.createAnalyser();
      const analyserR = ctx.createAnalyser();
      analyserL.fftSize = 256;
      analyserR.fftSize = 256;

      trimGain.connect(eqLow);
      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(colorFilter);
      colorFilter.connect(channelGain);
      channelGain.connect(splitter);
      splitter.connect(analyserL, 0);
      splitter.connect(analyserR, 1);
      channelGain.connect(crossfadeGain);
      colorFilter.connect(cueGain);

      return {
        source: null,
        stemSources: { vocals: null, drums: null, bass: null, other: null },
        stemGains,
        trimGain,
        eqLow,
        eqMid,
        eqHigh,
        colorFilter,
        channelGain,
        crossfadeGain,
        cueGain,
        analyserL,
        analyserR,
        splitter,
        playbackAnchorAudioTime: 0,
        playbackAnchorTrackTime: 0,
        scratchVelocity: 0,
        scratchNode: null,
        scratchPositionSamples: 0,
        wasPlayingBeforeScratch: false,
        wasPlayingBeforeCueHold: false,
        prePadFxLoop: null,
      };
    };

    this.deckNodes = {
      A: makeDeckNodes(),
      B: makeDeckNodes(),
    };

    // Master FX routing & master output chain
    this.samplerBus.connect(this.masterBus);
    this.masterBus.connect(this.fxUnits[1].input);
    this.fxUnits[1].output.connect(this.fxUnits[2].input);
    this.fxUnits[2].output.connect(this.masterGain);

    this.masterGain.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterSplitter);
    this.masterSplitter.connect(this.masterAnalyserL, 0);
    this.masterSplitter.connect(this.masterAnalyserR, 1);

    // Recording tap (silent passthrough)
    this.recNode = ctx.createScriptProcessor(2048, 2, 2);
    this.recNode.onaudioprocess = (ev) => {
      const inL = ev.inputBuffer.getChannelData(0);
      const inR = ev.inputBuffer.getChannelData(1);
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      outL.set(inL);
      outR.set(inR);
      if (this.state.isRecording) {
        this.recLeft.push(new Float32Array(inL));
        this.recRight.push(new Float32Array(inR));
      }
    };

    this.masterLimiter.connect(this.recNode);
    this.recNode.connect(ctx.destination);
    this.cueBus.connect(ctx.destination);

    // Initialize sampler pads
    this.state.sampler = createDefaultSamplerBuffers(ctx);

    this.applyMixerRouting();
    this.applyFxRouting();
  }

  public async initDemoTracks(): Promise<Track[]> {
    const ctx = this.getOrCreateContext();
    if (!this.demoTracksCache) {
      this.demoTracksCache = DEMO_TRACK_SPECS.map((spec) => synthesizeDemoTrack(ctx, spec));
    }
    return this.demoTracksCache;
  }

  public async decodeAudioFile(file: File): Promise<Track> {
    const ctx = await this.ensureAudioContext();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arrayBuffer);
    const bpm = detectBpm(buffer);
    const { peaks, lowPeaks, highPeaks } = extractWaveformPeaks(buffer, 1600);

    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    const parts = cleanName.split(' - ');
    const artist = parts.length > 1 ? parts[0].trim() : 'Local Crate';
    const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

    const palette = ['#06b6d4', '#ec4899', '#8b5cf6', '#10b981', '#f59e0b', '#3b82f6'];
    const color = palette[Math.floor(Math.random() * palette.length)];

    return {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      artist,
      bpm,
      musicalKey: 'AUTO',
      genre: 'Local Audio',
      duration: buffer.duration,
      color,
      isDemo: false,
      buffer,
      peaks,
      lowPeaks,
      highPeaks,
    };
  }

  public async loadTrackToDeck(deckId: DeckId, track: Track) {
    this.getOrCreateContext();
    this.stopDeckSource(deckId);

    const deck = this.state.decks[deckId];
    deck.track = track;
    deck.isPlaying = false;
    deck.isLoading = false;
    deck.currentTime = 0;
    deck.slipTime = 0;
    deck.duration = track.duration;
    deck.baseBpm = track.bpm;
    deck.pitchPercent = 0;
    deck.effectiveBpm = track.bpm;
    deck.cuePoint = 0;
    deck.syncActive = false;
    deck.loop = { active: false, start: 0, end: 0, beats: null };
    deck.hotCues = deck.hotCues.map((hc) => ({ ...hc, time: null }));
    deck.stems = createInitialStemState();

    this.applyStemGains(deckId);
    this.applyFxRouting();
    this.emit();
  }

  private getEffectiveStemGain(deck: DeckState, sid: StemId): number {
    const channels = deck.stems.channels;
    const anySolo = STEM_IDS.some((id) => channels[id].solo);
    const ch = channels[sid];
    if (anySolo) {
      return ch.solo && !ch.muted ? ch.volume : 0;
    }
    return ch.muted ? 0 : ch.volume;
  }

  private applyStemGains(deckId: DeckId) {
    if (!this.ctx || !this.deckNodes) return;
    const now = this.ctx.currentTime;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    STEM_IDS.forEach((sid) => {
      nodes.stemGains[sid].gain.setTargetAtTime(
        this.getEffectiveStemGain(deck, sid),
        now,
        0.015
      );
    });
  }

  public setStemControl(deckId: DeckId, stemId: StemId, patch: Partial<StemChannelControl>) {
    const deck = this.state.decks[deckId];
    Object.assign(deck.stems.channels[stemId], patch);
    this.applyStemGains(deckId);
    this.emit();
  }

  public applyStemPreset(
    deckId: DeckId,
    preset: 'FULL' | 'ACAPELLA' | 'INSTRUMENTAL' | 'DRUMS_BASS'
  ) {
    const deck = this.state.decks[deckId];
    STEM_IDS.forEach((sid) => {
      deck.stems.channels[sid].solo = false;
      deck.stems.channels[sid].muted = false;
      deck.stems.channels[sid].volume = 1;
    });
    if (preset === 'ACAPELLA') {
      deck.stems.channels.drums.muted = true;
      deck.stems.channels.bass.muted = true;
      deck.stems.channels.other.muted = true;
    } else if (preset === 'INSTRUMENTAL') {
      deck.stems.channels.vocals.muted = true;
    } else if (preset === 'DRUMS_BASS') {
      deck.stems.channels.vocals.muted = true;
      deck.stems.channels.other.muted = true;
    }
    this.applyStemGains(deckId);
    this.emit();
  }

  public async separateDeckStems(
    deckId: DeckId,
    mode: StemEngineMode,
    serverUrl = 'http://localhost:8000',
    modelName = 'htdemucs'
  ) {
    const ctx = await this.ensureAudioContext();
    const deck = this.state.decks[deckId];
    if (!deck.track?.buffer || deck.stems.isSeparating) return;

    deck.stems.isSeparating = true;
    deck.stems.progress = 2;
    deck.stems.error = null;
    this.emit();

    try {
      const buffers =
        mode === 'DEMUCS_SERVER'
          ? await separateStemsDemucs(ctx, deck.track.buffer, serverUrl, modelName, (pct) => {
              deck.stems.progress = pct;
              this.emit();
            })
          : await separateStemsSpectral(ctx, deck.track.buffer, (pct) => {
              deck.stems.progress = pct;
              this.emit();
            });

      deck.stems.buffers = buffers;
      deck.stems.ready = true;
      deck.stems.isSeparating = false;
      deck.stems.progress = 100;
      deck.stems.engineUsed = mode;
      this.applyStemGains(deckId);

      // Hot-swap seamless playback into 4 phase-locked stem sources if currently playing
      if (deck.isPlaying && !deck.isScratching) {
        this.syncCurrentTimeFromAudio(deckId);
        this.startDeckSource(deckId, deck.currentTime);
      }
      this.emit();
    } catch (err) {
      deck.stems.isSeparating = false;
      deck.stems.progress = 0;
      deck.stems.error = err instanceof Error ? err.message : 'Stem separation failed';
      this.emit();
    }
  }

  private getPlaybackRate(deck: DeckState): number {
    const baseRate = 1 + deck.pitchPercent / 100;
    return Math.max(0.25, Math.min(2.5, baseRate * (1 + deck.nudgeOffset)));
  }

  private getActiveSources(nodes: DeckAudioNodes): AudioBufferSourceNode[] {
    const list: AudioBufferSourceNode[] = [];
    if (nodes.source) list.push(nodes.source);
    STEM_IDS.forEach((sid) => {
      const s = nodes.stemSources[sid];
      if (s) list.push(s);
    });
    return list;
  }

  private startDeckSource(deckId: DeckId, startOffset?: number) {
    if (!this.ctx || !this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.track?.buffer) return;

    this.stopDeckSource(deckId);

    const pos = Math.max(
      0,
      Math.min(deck.duration - 0.01, startOffset !== undefined ? startOffset : deck.currentTime)
    );
    const rate = this.getPlaybackRate(deck);
    const hasLoop = deck.loop.active && deck.loop.end > deck.loop.start;

    if (deck.stems.ready && deck.stems.buffers) {
      const startWhen = this.ctx.currentTime + 0.005;
      const buffers = deck.stems.buffers;

      STEM_IDS.forEach((sid, idx) => {
        const src = this.ctx!.createBufferSource();
        src.buffer = buffers[sid];
        src.playbackRate.value = rate;
        if (hasLoop) {
          src.loop = true;
          src.loopStart = deck.loop.start;
          src.loopEnd = deck.loop.end;
        }
        src.connect(nodes.stemGains[sid]);
        if (idx === 0) {
          src.onended = () => {
            if (nodes.stemSources[sid] === src && deck.isPlaying && !deck.loop.active && !deck.isScratching) {
              deck.isPlaying = false;
              deck.currentTime = 0;
              this.stopDeckSource(deckId);
              this.emit();
            }
          };
        }
        src.start(startWhen, pos);
        nodes.stemSources[sid] = src;
      });

      this.applyStemGains(deckId);
      nodes.playbackAnchorAudioTime = startWhen;
      nodes.playbackAnchorTrackTime = pos;
    } else {
      const source = this.ctx.createBufferSource();
      source.buffer = deck.track.buffer;
      source.playbackRate.value = rate;

      if (hasLoop) {
        source.loop = true;
        source.loopStart = deck.loop.start;
        source.loopEnd = deck.loop.end;
      }

      source.connect(nodes.trimGain);
      source.onended = () => {
        if (nodes.source === source && deck.isPlaying && !deck.loop.active && !deck.isScratching) {
          deck.isPlaying = false;
          deck.currentTime = 0;
          nodes.source = null;
          this.emit();
        }
      };

      source.start(0, pos);
      nodes.source = source;
      nodes.playbackAnchorAudioTime = this.ctx.currentTime;
      nodes.playbackAnchorTrackTime = pos;
    }

    deck.currentTime = pos;
    deck.isPlaying = true;
  }

  private stopDeckSource(deckId: DeckId) {
    if (!this.deckNodes) return;
    const nodes = this.deckNodes[deckId];
    if (nodes.source) {
      try {
        nodes.source.onended = null;
        nodes.source.stop();
        nodes.source.disconnect();
      } catch {
        // ignore already stopped
      }
      nodes.source = null;
    }
    STEM_IDS.forEach((sid) => {
      const s = nodes.stemSources[sid];
      if (s) {
        try {
          s.onended = null;
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
        nodes.stemSources[sid] = null;
      }
    });
  }

  public async togglePlay(deckId: DeckId) {
    await this.ensureAudioContext();
    const deck = this.state.decks[deckId];
    if (!deck.track?.buffer) return;

    if (deck.isPlaying) {
      this.syncCurrentTimeFromAudio(deckId);
      this.stopDeckSource(deckId);
      deck.isPlaying = false;
    } else {
      if (deck.currentTime >= deck.duration - 0.05) {
        deck.currentTime = 0;
      }
      this.startDeckSource(deckId, deck.currentTime);
    }
    this.emit();
  }

  private syncCurrentTimeFromAudio(deckId: DeckId) {
    if (!this.ctx || !this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.isPlaying || deck.isScratching) return;

    const elapsedAudio = this.ctx.currentTime - nodes.playbackAnchorAudioTime;
    const rate = this.getPlaybackRate(deck);
    let trackPos = nodes.playbackAnchorTrackTime + elapsedAudio * rate;

    if (deck.loop.active && deck.loop.end > deck.loop.start) {
      const loopLen = deck.loop.end - deck.loop.start;
      if (trackPos >= deck.loop.end) {
        trackPos = deck.loop.start + ((trackPos - deck.loop.start) % loopLen);
      }
    }

    deck.currentTime = Math.max(0, Math.min(deck.duration, trackPos));
  }

  public seekDeck(deckId: DeckId, targetTime: number) {
    const deck = this.state.decks[deckId];
    if (!deck.track) return;
    const clamped = Math.max(0, Math.min(deck.duration - 0.01, targetTime));
    deck.currentTime = clamped;
    if (!deck.slipMode) {
      deck.slipTime = clamped;
    }
    if (deck.isPlaying && !deck.isScratching) {
      this.startDeckSource(deckId, clamped);
    }
    this.emit();
  }

  public quantizeTime(deck: DeckState, time: number): number {
    if (!deck.quantize || !deck.baseBpm) return time;
    const beatDur = 60 / deck.baseBpm;
    const snapUnit = beatDur / 2; // 1/2 beat snap for tight cueing
    return Math.max(0, Math.min(deck.duration, Math.round(time / snapUnit) * snapUnit));
  }

  // CDJ-style Cue Press & Release
  public async pressCue(deckId: DeckId) {
    await this.ensureAudioContext();
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.track?.buffer) return;

    if (deck.isPlaying) {
      // Pressing CUE while playing stops & returns to Cue Point
      this.stopDeckSource(deckId);
      deck.isPlaying = false;
      deck.currentTime = deck.cuePoint;
      nodes.wasPlayingBeforeCueHold = false;
    } else {
      // Paused: if near cuePoint, preview-play while held; otherwise set new Cue Point!
      if (Math.abs(deck.currentTime - deck.cuePoint) < 0.08) {
        nodes.wasPlayingBeforeCueHold = true;
        this.startDeckSource(deckId, deck.cuePoint);
      } else {
        deck.cuePoint = this.quantizeTime(deck, deck.currentTime);
        deck.currentTime = deck.cuePoint;
        nodes.wasPlayingBeforeCueHold = false;
      }
    }
    this.emit();
  }

  public releaseCue(deckId: DeckId) {
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (nodes.wasPlayingBeforeCueHold) {
      nodes.wasPlayingBeforeCueHold = false;
      this.stopDeckSource(deckId);
      deck.isPlaying = false;
      deck.currentTime = deck.cuePoint;
      this.emit();
    }
  }

  // Hot Cues
  public async triggerHotCue(deckId: DeckId, index: number) {
    await this.ensureAudioContext();
    const deck = this.state.decks[deckId];
    if (!deck.track?.buffer) return;
    const hc = deck.hotCues[index];
    if (!hc) return;

    if (hc.time === null) {
      this.syncCurrentTimeFromAudio(deckId);
      hc.time = this.quantizeTime(deck, deck.currentTime);
    } else {
      deck.currentTime = hc.time;
      this.startDeckSource(deckId, hc.time);
    }
    this.emit();
  }

  public deleteHotCue(deckId: DeckId, index: number) {
    const deck = this.state.decks[deckId];
    if (deck.hotCues[index]) {
      deck.hotCues[index].time = null;
      this.emit();
    }
  }

  // Pitch / Tempo / Sync
  public setPitch(deckId: DeckId, pitchPercent: number) {
    const deck = this.state.decks[deckId];
    const max = deck.pitchRange;
    deck.pitchPercent = Math.max(-max, Math.min(max, pitchPercent));
    deck.effectiveBpm = Math.round(deck.baseBpm * (1 + deck.pitchPercent / 100) * 10) / 10;
    deck.syncActive = false;
    this.updateDeckPlaybackRate(deckId);
    this.emit();
  }

  public setPitchRange(deckId: DeckId, range: 8 | 16 | 50) {
    const deck = this.state.decks[deckId];
    deck.pitchRange = range;
    if (Math.abs(deck.pitchPercent) > range) {
      deck.pitchPercent = Math.sign(deck.pitchPercent) * range;
      deck.effectiveBpm = Math.round(deck.baseBpm * (1 + deck.pitchPercent / 100) * 10) / 10;
      this.updateDeckPlaybackRate(deckId);
    }
    this.emit();
  }

  public setNudge(deckId: DeckId, offset: number) {
    const deck = this.state.decks[deckId];
    deck.nudgeOffset = offset;
    this.updateDeckPlaybackRate(deckId);
  }

  private updateDeckPlaybackRate(deckId: DeckId) {
    if (!this.ctx || !this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    const active = this.getActiveSources(nodes);
    if (active.length > 0 && deck.isPlaying) {
      this.syncCurrentTimeFromAudio(deckId);
      nodes.playbackAnchorAudioTime = this.ctx.currentTime;
      nodes.playbackAnchorTrackTime = deck.currentTime;
      const rate = this.getPlaybackRate(deck);
      active.forEach((src) => {
        src.playbackRate.setTargetAtTime(rate, this.ctx!.currentTime, 0.01);
      });
    }
  }

  public syncDeck(deckId: DeckId) {
    const otherId: DeckId = deckId === 'A' ? 'B' : 'A';
    const deck = this.state.decks[deckId];
    const other = this.state.decks[otherId];
    if (!deck.track || !other.track) return;

    this.syncCurrentTimeFromAudio(otherId);
    const targetBpm = other.effectiveBpm;
    let neededPitch = ((targetBpm / deck.baseBpm) - 1) * 100;

    if (Math.abs(neededPitch) > 16) {
      deck.pitchRange = 50;
    } else if (Math.abs(neededPitch) > 8 && deck.pitchRange < 16) {
      deck.pitchRange = 16;
    }

    neededPitch = Math.max(-deck.pitchRange, Math.min(deck.pitchRange, neededPitch));
    deck.pitchPercent = Math.round(neededPitch * 100) / 100;
    deck.effectiveBpm = Math.round(deck.baseBpm * (1 + deck.pitchPercent / 100) * 10) / 10;
    deck.syncActive = true;

    // Phase-align beat if both are playing
    if (deck.isPlaying && other.isPlaying) {
      const otherBeatDur = 60 / other.baseBpm;
      const deckBeatDur = 60 / deck.baseBpm;
      const otherBeatPhase = (other.currentTime % otherBeatDur) / otherBeatDur;
      const currentBeatIndex = Math.floor(deck.currentTime / deckBeatDur);
      const alignedTime = Math.min(
        deck.duration - 0.05,
        (currentBeatIndex + otherBeatPhase) * deckBeatDur
      );
      this.startDeckSource(deckId, alignedTime);
    } else {
      this.updateDeckPlaybackRate(deckId);
    }

    this.emit();
  }

  // Loops
  public setAutoLoop(deckId: DeckId, beats: number) {
    const deck = this.state.decks[deckId];
    if (!deck.track?.buffer) return;

    if (deck.loop.active && deck.loop.beats === beats) {
      this.exitLoop(deckId);
      return;
    }

    this.syncCurrentTimeFromAudio(deckId);
    const beatDur = 60 / deck.baseBpm;
    const start = this.quantizeTime(deck, deck.currentTime);
    const end = Math.min(deck.duration, start + beats * beatDur);

    if (end - start < 0.04) return;
    deck.loop = { active: true, start, end, beats };
    this.applyLoopToSource(deckId);
    this.emit();
  }

  public setLoopIn(deckId: DeckId) {
    const deck = this.state.decks[deckId];
    if (!deck.track) return;
    this.syncCurrentTimeFromAudio(deckId);
    const start = this.quantizeTime(deck, deck.currentTime);
    deck.loop = {
      active: false,
      start,
      end: deck.loop.end > start ? deck.loop.end : Math.min(deck.duration, start + (60 / deck.baseBpm) * 4),
      beats: null,
    };
    this.emit();
  }

  public setLoopOut(deckId: DeckId) {
    const deck = this.state.decks[deckId];
    if (!deck.track) return;
    this.syncCurrentTimeFromAudio(deckId);
    const end = this.quantizeTime(deck, deck.currentTime);
    if (end > deck.loop.start + 0.05) {
      deck.loop = { active: true, start: deck.loop.start, end, beats: null };
      this.applyLoopToSource(deckId);
      this.emit();
    }
  }

  public halveOrDoubleLoop(deckId: DeckId, factor: 0.5 | 2) {
    const deck = this.state.decks[deckId];
    if (!deck.loop.active) return;
    const len = (deck.loop.end - deck.loop.start) * factor;
    if (len < 0.04 || deck.loop.start + len > deck.duration) return;
    deck.loop.end = deck.loop.start + len;
    if (deck.loop.beats) {
      deck.loop.beats = deck.loop.beats * factor;
    }
    this.applyLoopToSource(deckId);
    this.emit();
  }

  public exitLoop(deckId: DeckId) {
    const deck = this.state.decks[deckId];
    if (!deck.loop.active) return;
    this.syncCurrentTimeFromAudio(deckId);
    deck.loop.active = false;
    deck.loop.beats = null;
    if (this.deckNodes) {
      this.getActiveSources(this.deckNodes[deckId]).forEach((src) => {
        src.loop = false;
      });
    }
    if (deck.slipMode && deck.isPlaying) {
      this.startDeckSource(deckId, deck.slipTime);
    }
    this.emit();
  }

  private applyLoopToSource(deckId: DeckId) {
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const active = this.getActiveSources(this.deckNodes[deckId]);
    if (active.length > 0 && deck.loop.active) {
      active.forEach((src) => {
        src.loop = true;
        src.loopStart = deck.loop.start;
        src.loopEnd = deck.loop.end;
      });
      if (deck.currentTime < deck.loop.start || deck.currentTime >= deck.loop.end) {
        this.startDeckSource(deckId, deck.loop.start);
      }
    }
  }

  public beatJump(deckId: DeckId, beats: number) {
    const deck = this.state.decks[deckId];
    if (!deck.track) return;
    this.syncCurrentTimeFromAudio(deckId);
    const delta = beats * (60 / deck.baseBpm);
    const next = Math.max(0, Math.min(deck.duration - 0.05, deck.currentTime + delta));
    if (deck.loop.active) {
      const len = deck.loop.end - deck.loop.start;
      const newStart = Math.max(0, Math.min(deck.duration - len, deck.loop.start + delta));
      deck.loop.start = newStart;
      deck.loop.end = newStart + len;
    }
    this.seekDeck(deckId, next);
  }

  // Momentary Pad FX (Beat Roll / Stutter / Echo / Brake)
  public triggerPadFx(deckId: DeckId, padIndex: number) {
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.track?.buffer) return;

    this.syncCurrentTimeFromAudio(deckId);
    deck.activePadFx = padIndex;
    nodes.prePadFxLoop = { ...deck.loop };

    const beatRolls = [0.125, 0.25, 0.5, 1];
    if (padIndex < 4) {
      // Beat roll loops (1/8, 1/4, 1/2, 1 beat)
      const beats = beatRolls[padIndex];
      const beatDur = 60 / deck.baseBpm;
      const start = deck.currentTime;
      const end = Math.min(deck.duration, start + beats * beatDur);
      deck.loop = { active: true, start, end, beats };
      this.applyLoopToSource(deckId);
    } else if (padIndex === 4) {
      // Lowpass sweep down
      nodes.colorFilter.type = 'lowpass';
      nodes.colorFilter.frequency.setTargetAtTime(320, this.ctx!.currentTime, 0.05);
      nodes.colorFilter.Q.setTargetAtTime(5.5, this.ctx!.currentTime, 0.05);
    } else if (padIndex === 5) {
      // Highpass sweep up
      nodes.colorFilter.type = 'highpass';
      nodes.colorFilter.frequency.setTargetAtTime(2200, this.ctx!.currentTime, 0.05);
      nodes.colorFilter.Q.setTargetAtTime(5.5, this.ctx!.currentTime, 0.05);
    } else if (padIndex === 6) {
      // Half-speed vinyl drag
      this.getActiveSources(nodes).forEach((src) => {
        src.playbackRate.setTargetAtTime(0.5, this.ctx!.currentTime, 0.06);
      });
    } else if (padIndex === 7) {
      // Double-speed chipmunk burst
      this.getActiveSources(nodes).forEach((src) => {
        src.playbackRate.setTargetAtTime(1.5, this.ctx!.currentTime, 0.03);
      });
    }

    this.emit();
  }

  public releasePadFx(deckId: DeckId) {
    if (!this.deckNodes || !this.ctx) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (deck.activePadFx === null) return;

    const prevFx = deck.activePadFx;
    deck.activePadFx = null;

    if (prevFx < 4 && nodes.prePadFxLoop) {
      deck.loop = nodes.prePadFxLoop;
      nodes.prePadFxLoop = null;
      this.getActiveSources(nodes).forEach((src) => {
        if (deck.loop.active) {
          src.loop = true;
          src.loopStart = deck.loop.start;
          src.loopEnd = deck.loop.end;
        } else {
          src.loop = false;
        }
      });
      if (deck.slipMode && deck.isPlaying) {
        this.startDeckSource(deckId, deck.slipTime);
      }
    } else if (prevFx === 4 || prevFx === 5) {
      this.applyChannelEqAndFilter(deckId);
    } else if (prevFx === 6 || prevFx === 7) {
      const rate = this.getPlaybackRate(deck);
      this.getActiveSources(nodes).forEach((src) => {
        src.playbackRate.setTargetAtTime(rate, this.ctx!.currentTime, 0.04);
      });
    }

    this.emit();
  }

  // Real Bi-Directional Vinyl Scratch Engine
  public async startScratch(deckId: DeckId) {
    await this.ensureAudioContext();
    if (!this.ctx || !this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.track?.buffer) return;

    this.syncCurrentTimeFromAudio(deckId);
    nodes.wasPlayingBeforeScratch = deck.isPlaying;
    deck.isScratching = true;
    nodes.scratchPositionSamples = Math.floor(deck.currentTime * deck.track.buffer.sampleRate);
    nodes.scratchVelocity = 0;

    // Pause native source and spin up real-time scratch buffer reader
    this.stopDeckSource(deckId);

    const buf = deck.track.buffer;
    const chL = buf.getChannelData(0);
    const chR = buf.numberOfChannels > 1 ? buf.getChannelData(1) : chL;
    const len = buf.length;
    const stemBufs = deck.stems.ready ? deck.stems.buffers : null;

    const scratchNode = this.ctx.createScriptProcessor(1024, 0, 2);
    scratchNode.onaudioprocess = (ev) => {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      const vel = nodes.scratchVelocity;
      // Decay velocity quickly when finger pauses on platter
      nodes.scratchVelocity *= 0.72;

      const gV = stemBufs ? this.getEffectiveStemGain(deck, 'vocals') : 0;
      const gD = stemBufs ? this.getEffectiveStemGain(deck, 'drums') : 0;
      const gB = stemBufs ? this.getEffectiveStemGain(deck, 'bass') : 0;
      const gO = stemBufs ? this.getEffectiveStemGain(deck, 'other') : 0;

      for (let i = 0; i < outL.length; i++) {
        nodes.scratchPositionSamples += vel;
        if (nodes.scratchPositionSamples < 0) nodes.scratchPositionSamples = 0;
        if (nodes.scratchPositionSamples >= len - 2) nodes.scratchPositionSamples = len - 2;

        const idx = Math.floor(nodes.scratchPositionSamples);
        const frac = nodes.scratchPositionSamples - idx;
        const speedAtten = Math.min(1, Math.abs(vel) * 1.4);

        let sL = 0;
        let sR = 0;
        if (stemBufs) {
          const sampleStem = (sb: AudioBuffer, g: number) => {
            if (g <= 0.001 || idx >= sb.length - 2) return;
            const l = sb.getChannelData(0);
            const r = sb.numberOfChannels > 1 ? sb.getChannelData(1) : l;
            sL += (l[idx] * (1 - frac) + l[idx + 1] * frac) * g;
            sR += (r[idx] * (1 - frac) + r[idx + 1] * frac) * g;
          };
          sampleStem(stemBufs.vocals, gV);
          sampleStem(stemBufs.drums, gD);
          sampleStem(stemBufs.bass, gB);
          sampleStem(stemBufs.other, gO);
        } else {
          sL = chL[idx] * (1 - frac) + chL[idx + 1] * frac;
          sR = chR[idx] * (1 - frac) + chR[idx + 1] * frac;
        }

        outL[i] = sL * speedAtten;
        outR[i] = sR * speedAtten;
      }
      deck.currentTime = nodes.scratchPositionSamples / buf.sampleRate;
    };

    scratchNode.connect(nodes.trimGain);
    nodes.scratchNode = scratchNode;
    this.emit();
  }

  public moveScratch(deckId: DeckId, deltaSeconds: number) {
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.track?.buffer || !deck.isScratching) return;

    const deltaSamples = deltaSeconds * deck.track.buffer.sampleRate;
    nodes.scratchVelocity = Math.max(-6, Math.min(6, deltaSamples / 256));
    deck.platterAngle = (deck.platterAngle + deltaSeconds * 200) % 360;
  }

  public endScratch(deckId: DeckId) {
    if (!this.deckNodes) return;
    const deck = this.state.decks[deckId];
    const nodes = this.deckNodes[deckId];
    if (!deck.isScratching) return;

    deck.isScratching = false;
    if (nodes.scratchNode) {
      nodes.scratchNode.disconnect();
      nodes.scratchNode.onaudioprocess = null;
      nodes.scratchNode = null;
    }

    if (nodes.wasPlayingBeforeScratch) {
      const resumeTime = deck.slipMode ? deck.slipTime : deck.currentTime;
      this.startDeckSource(deckId, resumeTime);
    }
    this.emit();
  }

  // Deck Mode Toggles
  public setDeckOption<K extends keyof DeckState>(deckId: DeckId, key: K, value: DeckState[K]) {
    const deck = this.state.decks[deckId];
    deck[key] = value;
    if (key === 'slipMode' && value === true) {
      deck.slipTime = deck.currentTime;
    }
    this.emit();
  }

  // Mixer Controls
  public updateChannelMixer(deckId: DeckId, patch: Partial<ChannelMixerState>) {
    Object.assign(this.state.mixer[deckId], patch);
    this.applyChannelEqAndFilter(deckId);
    this.applyMixerRouting();
    this.emit();
  }

  public updateMixer(patch: Partial<MixerState>) {
    Object.assign(this.state.mixer, patch);
    this.applyMixerRouting();
    this.emit();
  }

  private applyChannelEqAndFilter(deckId: DeckId) {
    if (!this.ctx || !this.deckNodes) return;
    const now = this.ctx.currentTime;
    const ch = this.state.mixer[deckId];
    const nodes = this.deckNodes[deckId];

    nodes.trimGain.gain.setTargetAtTime(ch.gain, now, 0.012);
    nodes.eqLow.gain.setTargetAtTime(ch.killLow ? -42 : ch.eqLow, now, 0.012);
    nodes.eqMid.gain.setTargetAtTime(ch.killMid ? -42 : ch.eqMid, now, 0.012);
    nodes.eqHigh.gain.setTargetAtTime(ch.killHigh ? -42 : ch.eqHigh, now, 0.012);

    if (Math.abs(ch.filter) < 0.03) {
      nodes.colorFilter.type = 'lowpass';
      nodes.colorFilter.frequency.setTargetAtTime(20000, now, 0.015);
      nodes.colorFilter.Q.setTargetAtTime(0.7, now, 0.015);
    } else if (ch.filter < 0) {
      // LPF sweep from 16kHz down to 140Hz
      const t = 1 + ch.filter; // 0 (full left) .. 1 (center)
      const freq = 140 * Math.pow(115, t);
      nodes.colorFilter.type = 'lowpass';
      nodes.colorFilter.frequency.setTargetAtTime(freq, now, 0.015);
      nodes.colorFilter.Q.setTargetAtTime(3.2, now, 0.015);
    } else {
      // HPF sweep from 40Hz up to 6500Hz
      const t = ch.filter; // 0 (center) .. 1 (full right)
      const freq = 40 * Math.pow(160, t);
      nodes.colorFilter.type = 'highpass';
      nodes.colorFilter.frequency.setTargetAtTime(freq, now, 0.015);
      nodes.colorFilter.Q.setTargetAtTime(3.2, now, 0.015);
    }
  }

  private computeCrossfadeGains(
    xfader: number,
    curve: CrossfaderCurve,
    reverse: boolean
  ): [number, number] {
    const pos = reverse ? -xfader : xfader; // -1 (A) to +1 (B)
    const norm = (pos + 1) / 2; // 0 (full A) to 1 (full B)

    if (curve === 'CUT') {
      const gainA = norm < 0.92 ? 1 : Math.max(0, (1 - norm) / 0.08);
      const gainB = norm > 0.08 ? 1 : Math.max(0, norm / 0.08);
      return [gainA, gainB];
    }
    if (curve === 'LINEAR') {
      return [1 - norm, norm];
    }
    // SMOOTH equal-power curve
    const gainA = Math.cos(norm * Math.PI * 0.5);
    const gainB = Math.sin(norm * Math.PI * 0.5);
    return [gainA, gainB];
  }

  private applyMixerRouting() {
    if (!this.ctx || !this.deckNodes || !this.masterGain || !this.cueBus) return;
    const now = this.ctx.currentTime;
    const m = this.state.mixer;

    const [xfA, xfB] = this.computeCrossfadeGains(
      m.crossfader,
      m.crossfaderCurve,
      m.crossfaderReverse
    );

    this.deckNodes.A.channelGain.gain.setTargetAtTime(m.A.fader, now, 0.012);
    this.deckNodes.B.channelGain.gain.setTargetAtTime(m.B.fader, now, 0.012);

    this.deckNodes.A.crossfadeGain.gain.setTargetAtTime(xfA, now, 0.012);
    this.deckNodes.B.crossfadeGain.gain.setTargetAtTime(xfB, now, 0.012);

    // Headphone Cue PFL Monitoring
    const anyCue = m.A.cuePfl || m.B.cuePfl;
    const cueMonitorScale = this.state.cueMonitorActive && anyCue ? (1 - m.cueMix) * m.cueVolume : 0;
    this.deckNodes.A.cueGain.gain.setTargetAtTime(m.A.cuePfl ? 0.85 : 0, now, 0.015);
    this.deckNodes.B.cueGain.gain.setTargetAtTime(m.B.cuePfl ? 0.85 : 0, now, 0.015);
    this.cueBus.gain.setTargetAtTime(cueMonitorScale, now, 0.015);

    const masterAtten =
      this.state.cueMonitorActive && anyCue
        ? m.masterVolume * Math.max(0.15, m.cueMix)
        : m.masterVolume;
    this.masterGain.gain.setTargetAtTime(masterAtten, now, 0.015);
  }

  public toggleCueMonitor() {
    this.state.cueMonitorActive = !this.state.cueMonitorActive;
    this.applyMixerRouting();
    this.emit();
  }

  // FX Units
  public updateFxUnit(id: 1 | 2, patch: Partial<FxUnitState>) {
    Object.assign(this.state.fx[id], patch);
    this.applyFxRouting();
    this.emit();
  }

  private applyFxRouting() {
    if (!this.deckNodes || !this.fxUnits || !this.masterBus) return;
    const fx1 = this.state.fx[1];
    const fx2 = this.state.fx[2];

    const getTargetBpm = (target: FxUnitState['target']) => {
      if (target === 'A') return this.state.decks.A.effectiveBpm;
      if (target === 'B') return this.state.decks.B.effectiveBpm;
      return Math.max(this.state.decks.A.effectiveBpm, this.state.decks.B.effectiveBpm);
    };

    this.fxUnits[1].update({
      enabled: fx1.enabled,
      type: fx1.type,
      mix: fx1.mix,
      param: fx1.param,
      beatDiv: BEAT_DIVISIONS[fx1.beatDivIndex] ?? 0.5,
      bpm: getTargetBpm(fx1.target),
    });

    this.fxUnits[2].update({
      enabled: fx2.enabled,
      type: fx2.type,
      mix: fx2.mix,
      param: fx2.param,
      beatDiv: BEAT_DIVISIONS[fx2.beatDivIndex] ?? 1,
      bpm: getTargetBpm(fx2.target),
    });

    // Reconnect Deck crossfadeGains based on FX routing
    // Note: FX1 & FX2 live in series before masterGain when target is MASTER;
    // when target is A or B, we bypass them on master if not targeted, or simply route deck -> FX -> master!
    // Cleanest zero-click topology: FX1 & FX2 sit on Master when targeted to MASTER;
    // Actually, routing Deck A -> (FX1 if target A) -> (FX2 if target A) -> MasterBus,
    // and MasterBus -> (FX1 if target MASTER) -> (FX2 if target MASTER) -> MasterGain!
    // Let's wire this safely cleanly:
    this.deckNodes.A.crossfadeGain.disconnect();
    this.deckNodes.B.crossfadeGain.disconnect();
    this.deckNodes.A.cueGain.disconnect();
    this.deckNodes.B.cueGain.disconnect();

    this.deckNodes.A.cueGain.connect(this.cueBus!);
    this.deckNodes.B.cueGain.connect(this.cueBus!);

    // For zero-click, keep FX1 & FX2 in Master chain when MASTER, or if targeted to A/B,
    // route only that deck through its assigned FX unit, and connect MasterBus cleanly!
    this.fxUnits[1].output.disconnect();
    this.fxUnits[2].output.disconnect();
    this.masterBus.disconnect();

    // Build Deck A chain
    let tailA: AudioNode = this.deckNodes.A.crossfadeGain;
    if (fx1.target === 'A') {
      tailA.connect(this.fxUnits[1].input);
      tailA = this.fxUnits[1].output;
    }
    if (fx2.target === 'A') {
      tailA.connect(this.fxUnits[2].input);
      tailA = this.fxUnits[2].output;
    }
    tailA.connect(this.masterBus);

    // Build Deck B chain
    let tailB: AudioNode = this.deckNodes.B.crossfadeGain;
    if (fx1.target === 'B') {
      tailB.connect(this.fxUnits[1].input);
      tailB = this.fxUnits[1].output;
    }
    if (fx2.target === 'B') {
      tailB.connect(this.fxUnits[2].input);
      tailB = this.fxUnits[2].output;
    }
    tailB.connect(this.masterBus);

    // Build Master chain
    let tailMaster: AudioNode = this.masterBus;
    if (fx1.target === 'MASTER') {
      tailMaster.connect(this.fxUnits[1].input);
      tailMaster = this.fxUnits[1].output;
    }
    if (fx2.target === 'MASTER') {
      tailMaster.connect(this.fxUnits[2].input);
      tailMaster = this.fxUnits[2].output;
    }
    tailMaster.connect(this.masterGain!);
  }

  // Sampler
  public async triggerSamplerPad(padId: number) {
    const ctx = await this.ensureAudioContext();
    if (!this.samplerBus) return;
    const pad = this.state.sampler[padId];
    if (!pad?.buffer) return;

    const existing = this.activeSamplerSources.get(padId);
    if (existing) {
      try {
        existing.stop();
        existing.disconnect();
      } catch {
        // ignore
      }
      this.activeSamplerSources.delete(padId);
      if (pad.loop && pad.isPlaying) {
        pad.isPlaying = false;
        this.emit();
        return;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = pad.buffer;
    src.loop = pad.loop;
    const gain = ctx.createGain();
    gain.gain.value = pad.volume;
    src.connect(gain);
    gain.connect(this.samplerBus);

    pad.isPlaying = true;
    this.activeSamplerSources.set(padId, src);
    src.onended = () => {
      if (this.activeSamplerSources.get(padId) === src) {
        this.activeSamplerSources.delete(padId);
        pad.isPlaying = false;
        this.emit();
      }
    };

    src.start(0);
    this.emit();
  }

  public setSamplerPadOption(padId: number, patch: Partial<SamplerPad>) {
    const pad = this.state.sampler[padId];
    if (!pad) return;
    Object.assign(pad, patch);
    this.emit();
  }

  public setSamplerMasterVolume(vol: number) {
    this.state.samplerMasterVolume = vol;
    if (this.samplerBus && this.ctx) {
      this.samplerBus.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  public async loadCustomSample(padId: number, file: File) {
    const ctx = await this.ensureAudioContext();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const pad = this.state.sampler[padId];
    if (pad) {
      const base = file.name.replace(/\.[^/.]+$/, '');
      pad.buffer = buf;
      pad.name = base;
      pad.shortLabel = base.slice(0, 7).toUpperCase();
      pad.isCustom = true;
      this.emit();
    }
  }

  // Recording (WAV Export)
  public async toggleRecording(): Promise<Blob | null> {
    await this.ensureAudioContext();
    if (!this.state.isRecording) {
      this.recLeft = [];
      this.recRight = [];
      this.recStartTime = performance.now();
      this.state.isRecording = true;
      this.state.recordingDuration = 0;
      this.emit();
      return null;
    } else {
      this.state.isRecording = false;
      const blob = encodeWav(this.recLeft, this.recRight, this.ctx!.sampleRate);
      this.recLeft = [];
      this.recRight = [];
      this.emit();
      return blob;
    }
  }

  // Auto-Transition / Auto-DJ
  private transitionTimer: number | null = null;

  public triggerAutoTransition(onComplete?: (toDeck: DeckId) => void) {
    const xf = this.state.mixer.crossfader;
    const fromDeck: DeckId = xf <= 0 ? 'A' : 'B';
    const toDeck: DeckId = fromDeck === 'A' ? 'B' : 'A';
    const targetXf = toDeck === 'B' ? 1 : -1;

    if (!this.state.decks[toDeck].isPlaying && this.state.decks[toDeck].track) {
      this.syncDeck(toDeck);
      void this.togglePlay(toDeck);
    }

    if (this.transitionTimer !== null) {
      window.clearInterval(this.transitionTimer);
    }

    const startXf = xf;
    const durationMs = 4500;
    const startTime = performance.now();

    this.transitionTimer = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth S-curve
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.updateMixer({ crossfader: startXf + (targetXf - startXf) * eased });

      if (t >= 1) {
        window.clearInterval(this.transitionTimer!);
        this.transitionTimer = null;
        if (this.state.decks[fromDeck].isPlaying) {
          void this.togglePlay(fromDeck);
        }
        onComplete?.(toDeck);
      }
    }, 30);
  }

  public setAutoDj(enabled: boolean) {
    this.state.autoDj = enabled;
    this.emit();
  }

  // Real-time Spectrum Data for Top Visualizer
  public getMasterSpectrum(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.masterAnalyserL) return false;
    this.masterAnalyserL.getByteFrequencyData(out);
    return true;
  }

  private computePeak(analyser: AnalyserNode): number {
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    let max = 0;
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs((data[i] - 128) / 128);
      if (v > max) max = v;
    }
    return Math.min(1, max * 1.45);
  }

  private startLoop() {
    this.lastTickTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastTickTime) / 1000);
      this.lastTickTime = now;

      let changed = false;

      (['A', 'B'] as DeckId[]).forEach((id) => {
        const deck = this.state.decks[id];
        if (deck.isPlaying && !deck.isScratching) {
          this.syncCurrentTimeFromAudio(id);
          const rate = this.getPlaybackRate(deck);
          // 33.3 RPM = 200 deg/sec
          deck.platterAngle = (deck.platterAngle + dt * 200 * rate) % 360;
          if (deck.slipMode) {
            deck.slipTime = Math.min(deck.duration, deck.slipTime + dt * rate);
          } else {
            deck.slipTime = deck.currentTime;
          }
          changed = true;
        } else if (deck.isScratching) {
          if (deck.slipMode && this.deckNodes?.[id].wasPlayingBeforeScratch) {
            deck.slipTime = Math.min(deck.duration, deck.slipTime + dt * this.getPlaybackRate(deck));
          }
          changed = true;
        }
      });

      if (this.deckNodes && this.masterAnalyserL && this.masterAnalyserR) {
        this.state.mixer.A.vuLeft = this.computePeak(this.deckNodes.A.analyserL);
        this.state.mixer.A.vuRight = this.computePeak(this.deckNodes.A.analyserR);
        this.state.mixer.B.vuLeft = this.computePeak(this.deckNodes.B.analyserL);
        this.state.mixer.B.vuRight = this.computePeak(this.deckNodes.B.analyserR);
        this.state.mixer.masterVuLeft = this.computePeak(this.masterAnalyserL);
        this.state.mixer.masterVuRight = this.computePeak(this.masterAnalyserR);
        changed = true;
      }

      if (this.state.isRecording) {
        this.state.recordingDuration = (now - this.recStartTime) / 1000;
        changed = true;
      }

      if (changed) {
        this.emit();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.transitionTimer !== null) clearInterval(this.transitionTimer);
    this.stopDeckSource('A');
    this.stopDeckSource('B');
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const djEngine = new DjAudioEngine();
