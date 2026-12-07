import type { FxType } from '../types/dj';

export const BEAT_DIVISIONS = [0.25, 0.5, 0.75, 1, 2];
export const BEAT_LABELS = ['1/4', '1/2', '3/4', '1', '2'];

function createReverbImpulse(ctx: AudioContext, duration = 2.1, decay = 2.6): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * duration);
  const impulse = ctx.createBuffer(2, length, sr);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const env = Math.pow(1 - i / length, decay);
    left[i] = (Math.random() * 2 - 1) * env;
    right[i] = (Math.random() * 2 - 1) * env;
  }
  return impulse;
}

function makeBitcrushCurve(bits: number): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const step = Math.pow(0.5, bits - 1);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.round(x / step) * step;
  }
  return curve;
}

/**
 * Real-time Web Audio DSP FX Unit supporting:
 * ECHO, REVERB, FLANGER, BITCRUSHER, SLICER, FILTER
 */
export class DjFxProcessor {
  public readonly input: GainNode;
  public readonly output: GainNode;

  private readonly ctx: AudioContext;
  private readonly dryGain: GainNode;
  private readonly wetGain: GainNode;

  // Effect nodes
  private readonly delayNode: DelayNode;
  private readonly delayFeedback: GainNode;
  private readonly delayFilter: BiquadFilterNode;
  private readonly echoOut: GainNode;

  private readonly convolver: ConvolverNode;
  private readonly reverbOut: GainNode;

  private readonly flangerDelay: DelayNode;
  private readonly flangerLfo: OscillatorNode;
  private readonly flangerLfoGain: GainNode;
  private readonly flangerFeedback: GainNode;
  private readonly flangerOut: GainNode;

  private readonly bitcrusherShaper: WaveShaperNode;
  private readonly bitcrusherOut: GainNode;

  private readonly slicerGain: GainNode;
  private readonly slicerLfo: OscillatorNode;
  private readonly slicerLfoDepth: GainNode;
  private readonly slicerOut: GainNode;

  private readonly fxFilter: BiquadFilterNode;
  private readonly fxFilterOut: GainNode;

  private currentType: FxType = 'ECHO';
  private enabled = false;
  private mix = 0.5;
  private param = 0.5;
  private beatDiv = 0.5;
  private bpm = 124;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();

    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);
    this.wetGain.connect(this.output);

    // 1. ECHO (Tempo-synced Delay + Feedback + Damping LP)
    this.delayNode = ctx.createDelay(4.0);
    this.delayFeedback = ctx.createGain();
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 3200;
    this.echoOut = ctx.createGain();

    this.input.connect(this.delayNode);
    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.echoOut);

    // 2. REVERB
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = createReverbImpulse(ctx, 2.2, 2.7);
    this.reverbOut = ctx.createGain();
    this.input.connect(this.convolver);
    this.convolver.connect(this.reverbOut);

    // 3. FLANGER
    this.flangerDelay = ctx.createDelay(0.1);
    this.flangerDelay.delayTime.value = 0.005;
    this.flangerLfo = ctx.createOscillator();
    this.flangerLfo.type = 'sine';
    this.flangerLfo.frequency.value = 0.45;
    this.flangerLfoGain = ctx.createGain();
    this.flangerLfoGain.gain.value = 0.003;
    this.flangerFeedback = ctx.createGain();
    this.flangerFeedback.gain.value = 0.55;
    this.flangerOut = ctx.createGain();

    this.flangerLfo.connect(this.flangerLfoGain);
    this.flangerLfoGain.connect(this.flangerDelay.delayTime);
    this.flangerLfo.start();

    this.input.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerFeedback);
    this.flangerFeedback.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerOut);

    // 4. BITCRUSHER
    this.bitcrusherShaper = ctx.createWaveShaper();
    this.bitcrusherShaper.curve = makeBitcrushCurve(4);
    this.bitcrusherOut = ctx.createGain();
    this.input.connect(this.bitcrusherShaper);
    this.bitcrusherShaper.connect(this.bitcrusherOut);

    // 5. SLICER (Rhythmic Tempo Gate)
    this.slicerGain = ctx.createGain();
    this.slicerGain.gain.value = 0.5;
    this.slicerLfo = ctx.createOscillator();
    this.slicerLfo.type = 'square';
    this.slicerLfo.frequency.value = 4;
    this.slicerLfoDepth = ctx.createGain();
    this.slicerLfoDepth.gain.value = 0.5;
    this.slicerOut = ctx.createGain();

    this.slicerLfo.connect(this.slicerLfoDepth);
    this.slicerLfoDepth.connect(this.slicerGain.gain);
    this.slicerLfo.start();

    this.input.connect(this.slicerGain);
    this.slicerGain.connect(this.slicerOut);

    // 6. RESONANT FILTER FX
    this.fxFilter = ctx.createBiquadFilter();
    this.fxFilter.type = 'bandpass';
    this.fxFilter.frequency.value = 1200;
    this.fxFilter.Q.value = 4.2;
    this.fxFilterOut = ctx.createGain();
    this.input.connect(this.fxFilter);
    this.fxFilter.connect(this.fxFilterOut);

    // Connect all individual effect outputs to wetGain
    this.echoOut.connect(this.wetGain);
    this.reverbOut.connect(this.wetGain);
    this.flangerOut.connect(this.wetGain);
    this.bitcrusherOut.connect(this.wetGain);
    this.slicerOut.connect(this.wetGain);
    this.fxFilterOut.connect(this.wetGain);

    this.applyState();
  }

  public update(params: {
    enabled: boolean;
    type: FxType;
    mix: number;
    param: number;
    beatDiv: number;
    bpm: number;
  }) {
    const prevType = this.currentType;
    this.enabled = params.enabled;
    this.currentType = params.type;
    this.mix = params.mix;
    this.param = params.param;
    this.beatDiv = params.beatDiv;
    this.bpm = Math.max(60, Math.min(200, params.bpm));
    if (prevType !== params.type && params.type === 'BITCRUSHER') {
      const bits = Math.max(2, Math.round(7 - this.param * 5));
      this.bitcrusherShaper.curve = makeBitcrushCurve(bits);
    }
    this.applyState();
  }

  private applyState() {
    const now = this.ctx.currentTime;
    const beatSec = 60 / this.bpm;
    const activeMix = this.enabled ? this.mix : 0;

    const isInsertFx =
      this.enabled &&
      (this.currentType === 'SLICER' ||
        this.currentType === 'BITCRUSHER' ||
        this.currentType === 'FILTER');

    const dryLevel = isInsertFx ? 1 - activeMix : 1 - activeMix * 0.35;
    this.dryGain.gain.setTargetAtTime(dryLevel, now, 0.015);
    this.wetGain.gain.setTargetAtTime(activeMix, now, 0.015);

    const isEcho = this.enabled && this.currentType === 'ECHO';
    const isReverb = this.enabled && this.currentType === 'REVERB';
    const isFlanger = this.enabled && this.currentType === 'FLANGER';
    const isCrush = this.enabled && this.currentType === 'BITCRUSHER';
    const isSlicer = this.enabled && this.currentType === 'SLICER';
    const isFilter = this.enabled && this.currentType === 'FILTER';

    // 1. Echo
    const delayTime = Math.max(0.03, Math.min(2.0, beatSec * this.beatDiv));
    this.delayNode.delayTime.setTargetAtTime(delayTime, now, 0.02);
    this.delayFeedback.gain.setTargetAtTime(isEcho ? 0.15 + this.param * 0.65 : 0, now, 0.02);
    this.delayFilter.frequency.setTargetAtTime(1200 + this.param * 5200, now, 0.03);
    this.echoOut.gain.setTargetAtTime(isEcho ? 1.0 : 0, now, 0.015);

    // 2. Reverb
    this.reverbOut.gain.setTargetAtTime(isReverb ? 0.7 + this.param * 0.8 : 0, now, 0.02);

    // 3. Flanger
    this.flangerLfo.frequency.setTargetAtTime(0.15 + this.param * 2.4, now, 0.03);
    this.flangerFeedback.gain.setTargetAtTime(isFlanger ? 0.25 + this.param * 0.6 : 0, now, 0.02);
    this.flangerOut.gain.setTargetAtTime(isFlanger ? 0.9 : 0, now, 0.015);

    // 4. Bitcrusher
    if (isCrush) {
      const bits = Math.max(2, Math.round(7 - this.param * 5));
      this.bitcrusherShaper.curve = makeBitcrushCurve(bits);
    }
    this.bitcrusherOut.gain.setTargetAtTime(isCrush ? 0.95 : 0, now, 0.015);

    // 5. Slicer (tempo-locked gating)
    const sliceHz = (1 / (beatSec * this.beatDiv)) * (0.5 + this.param * 1.5);
    this.slicerLfo.frequency.setTargetAtTime(Math.max(1, Math.min(24, sliceHz)), now, 0.02);
    this.slicerOut.gain.setTargetAtTime(isSlicer ? 1.0 : 0, now, 0.015);

    // 6. Resonant Filter
    const cutoff = 160 * Math.pow(60, this.param);
    this.fxFilter.frequency.setTargetAtTime(Math.min(12000, cutoff), now, 0.02);
    this.fxFilterOut.gain.setTargetAtTime(isFilter ? 1.35 : 0, now, 0.015);
  }
}
