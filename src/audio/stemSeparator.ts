import type { StemBuffers } from '../types/dj';

const FFT_SIZE = 2048;
const HOP_SIZE = 1024; // 50% overlap with sine window -> exact COLA = 1.0

// Precompute bit-reversal and twiddle factors for FFT_SIZE = 2048
const BIT_REV = new Uint16Array(FFT_SIZE);
const COS_TABLE = new Float32Array(FFT_SIZE / 2);
const SIN_TABLE = new Float32Array(FFT_SIZE / 2);
const SINE_WIN = new Float32Array(FFT_SIZE);

(() => {
  const bits = Math.log2(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    let rev = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    BIT_REV[i] = rev;
    SINE_WIN[i] = Math.sin((Math.PI * i) / FFT_SIZE);
  }
  for (let i = 0; i < FFT_SIZE / 2; i++) {
    const angle = (-2 * Math.PI * i) / FFT_SIZE;
    COS_TABLE[i] = Math.cos(angle);
    SIN_TABLE[i] = Math.sin(angle);
  }
})();

function fftInPlace(re: Float32Array, im: Float32Array, inverse: boolean) {
  const n = FFT_SIZE;
  for (let i = 0; i < n; i++) {
    const j = BIT_REV[i];
    if (i < j) {
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let j = 0; j < half; j++) {
        const idx = j * step;
        const wr = COS_TABLE[idx];
        const wi = inverse ? -SIN_TABLE[idx] : SIN_TABLE[idx];
        const k = i + j;
        const l = k + half;
        const tr = re[l] * wr - im[l] * wi;
        const ti = re[l] * wi + im[l] * wr;
        re[l] = re[k] - tr;
        im[l] = im[k] - ti;
        re[k] += tr;
        im[k] += ti;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const length = buffer.length;
  const sampleRate = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = numCh > 1 ? buffer.getChannelData(1) : ch0;

  const wavBuf = new ArrayBuffer(44 + length * 4);
  const view = new DataView(wavBuf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length * 4, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const l = Math.max(-1, Math.min(1, ch0[i]));
    const r = Math.max(-1, Math.min(1, ch1[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([wavBuf], { type: 'audio/wav' });
}

/**
 * Built-in Offline Browser Stem Separator using STFT + Harmonic-Percussive
 * Source Separation (HPSS) + Mid/Side Spectral Wiener Masking.
 * Guarantees partition-of-unity masks so all 4 stems sum cleanly back to original.
 */
export async function separateStemsSpectral(
  ctx: BaseAudioContext,
  source: AudioBuffer,
  onProgress?: (pct: number) => void
): Promise<StemBuffers> {
  const sr = source.sampleRate;
  const length = source.length;
  const srcL = source.getChannelData(0);
  const srcR = source.numberOfChannels > 1 ? source.getChannelData(1) : srcL;

  const numFrames = Math.ceil(length / HOP_SIZE) + 1;
  const halfBins = FFT_SIZE / 2 + 1; // 1025 bins

  // Allocate output buffers
  const vocalsBuf = ctx.createBuffer(2, length, sr);
  const drumsBuf = ctx.createBuffer(2, length, sr);
  const bassBuf = ctx.createBuffer(2, length, sr);
  const otherBuf = ctx.createBuffer(2, length, sr);

  const vocL = vocalsBuf.getChannelData(0);
  const vocR = vocalsBuf.getChannelData(1);
  const drmL = drumsBuf.getChannelData(0);
  const drmR = drumsBuf.getChannelData(1);
  const basL = bassBuf.getChannelData(0);
  const basR = bassBuf.getChannelData(1);
  const othL = otherBuf.getChannelData(0);
  const othR = otherBuf.getChannelData(1);

  // Pass 1: Compute STFT magnitude spectrogram for Mid and Side
  const magMid = new Float32Array(numFrames * halfBins);
  const magSide = new Float32Array(numFrames * halfBins);

  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);

  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP_SIZE - HOP_SIZE;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = start + i;
      const l = idx >= 0 && idx < length ? srcL[idx] : 0;
      const r = idx >= 0 && idx < length ? srcR[idx] : 0;
      re[i] = (l + r) * 0.5 * SINE_WIN[i];
      im[i] = (l - r) * 0.5 * SINE_WIN[i]; // Pack Mid in real, Side in imag for 2-for-1 real FFT!
    }

    fftInPlace(re, im, false);

    const frameOffset = f * halfBins;
    for (let k = 0; k < halfBins; k++) {
      const rk = re[k];
      const ik = im[k];
      const conjIdx = k === 0 ? 0 : FFT_SIZE - k;
      const rConj = re[conjIdx];
      const iConj = im[conjIdx];

      // Recover separate Mid & Side complex spectra
      const midRe = 0.5 * (rk + rConj);
      const midIm = 0.5 * (ik - iConj);
      const sideRe = 0.5 * (ik + iConj);
      const sideIm = 0.5 * (rConj - rk);

      magMid[frameOffset + k] = Math.hypot(midRe, midIm);
      magSide[frameOffset + k] = Math.hypot(sideRe, sideIm);
    }

    if (f % 120 === 0) {
      onProgress?.(Math.round((f / numFrames) * 35));
      await yieldFrame();
    }
  }

  // Frequency bin lookup constants
  const binHz = sr / FFT_SIZE;
  const bassMaxBin = Math.round(215 / binHz);
  const vocalMinBin = Math.round(230 / binHz);
  const vocalMaxBin = Math.round(5200 / binHz);
  const hatMinBin = Math.round(5500 / binHz);

  // Pass 2: Compute HPSS + Mid/Side Wiener Masks and Overlap-Add Synthesize 4 Stems
  const reL = new Float32Array(FFT_SIZE);
  const imL = new Float32Array(FFT_SIZE);
  const reR = new Float32Array(FFT_SIZE);
  const imR = new Float32Array(FFT_SIZE);

  const tmpReL = new Float32Array(FFT_SIZE);
  const tmpImL = new Float32Array(FFT_SIZE);
  const tmpReR = new Float32Array(FFT_SIZE);
  const tmpImR = new Float32Array(FFT_SIZE);

  const maskV = new Float32Array(halfBins);
  const maskD = new Float32Array(halfBins);
  const maskB = new Float32Array(halfBins);
  const maskO = new Float32Array(halfBins);

  const timeRadius = 4;
  const freqRadius = 4;

  const overlapAdd = (
    outL: Float32Array,
    outR: Float32Array,
    mask: Float32Array,
    startSample: number
  ) => {
    for (let k = 0; k < halfBins; k++) {
      const m = mask[k];
      tmpReL[k] = reL[k] * m;
      tmpImL[k] = imL[k] * m;
      tmpReR[k] = reR[k] * m;
      tmpImR[k] = imR[k] * m;
      if (k > 0 && k < FFT_SIZE / 2) {
        const ck = FFT_SIZE - k;
        tmpReL[ck] = reL[ck] * m;
        tmpImL[ck] = imL[ck] * m;
        tmpReR[ck] = reR[ck] * m;
        tmpImR[ck] = imR[ck] * m;
      }
    }
    fftInPlace(tmpReL, tmpImL, true);
    fftInPlace(tmpReR, tmpImR, true);

    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = startSample + i;
      if (idx >= 0 && idx < length) {
        const w = SINE_WIN[i];
        outL[idx] += tmpReL[i] * w;
        outR[idx] += tmpReR[i] * w;
      }
    }
  };

  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP_SIZE - HOP_SIZE;
    const frameOffset = f * halfBins;

    // Forward FFT for L and R
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = start + i;
      const w = SINE_WIN[i];
      reL[i] = idx >= 0 && idx < length ? srcL[idx] * w : 0;
      imL[i] = 0;
      reR[i] = idx >= 0 && idx < length ? srcR[idx] * w : 0;
      imR[i] = 0;
    }
    fftInPlace(reL, imL, false);
    fftInPlace(reR, imR, false);

    // Build 4 Wiener masks for frame f
    const fMin = Math.max(0, f - timeRadius);
    const fMax = Math.min(numFrames - 1, f + timeRadius);
    const fCount = fMax - fMin + 1;

    for (let k = 0; k < halfBins; k++) {
      const mMid = magMid[frameOffset + k];
      const mSide = magSide[frameOffset + k];
      const totalMag = mMid + mSide + 1e-8;

      // Temporal average (Harmonic estimate)
      let harmSum = 0;
      for (let tf = fMin; tf <= fMax; tf++) {
        harmSum += magMid[tf * halfBins + k] + magSide[tf * halfBins + k];
      }
      const harm = harmSum / fCount;

      // Spectral average (Percussive estimate)
      const kMin = Math.max(0, k - freqRadius);
      const kMax = Math.min(halfBins - 1, k + freqRadius);
      let percSum = 0;
      for (let tk = kMin; tk <= kMax; tk++) {
        percSum += magMid[frameOffset + tk] + magSide[frameOffset + tk];
      }
      const perc = percSum / (kMax - kMin + 1);

      const h2 = harm * harm;
      const p2 = perc * perc;
      const hpDenom = h2 + p2 + 1e-12;
      const harmRatio = h2 / hpDenom;
      const percRatio = p2 / hpDenom;

      // Center (Mid) dominance for vocal extraction
      const centerRatio = Math.max(0, Math.min(1, (mMid - mSide * 0.85) / totalMag));

      let wBass = 0;
      let wDrums = 0;
      let wVocals = 0;
      let wOther = 0;

      if (k <= bassMaxBin) {
        // Sub & Bass range: harmonic energy -> Bass, sharp attack -> Kick Drum
        const kickTransient = percRatio * (k > 2 ? 0.85 : 0.35);
        wBass = harmRatio * 0.95 + (1 - kickTransient) * 0.35;
        wDrums = kickTransient * 0.9;
        wOther = 0.03;
      } else {
        // Vocal formant weighting (230 Hz - 5.2 kHz)
        const inVocalBand =
          k >= vocalMinBin && k <= vocalMaxBin
            ? Math.sin(((k - vocalMinBin) / (vocalMaxBin - vocalMinBin)) * Math.PI) * 0.75 + 0.25
            : k > vocalMaxBin && k < hatMinBin
              ? 0.15
              : 0.02;

        wVocals = harmRatio * Math.pow(centerRatio, 1.35) * inVocalBand * 1.45;
        wDrums = percRatio * (k >= hatMinBin ? 1.35 : 1.05);
        wOther = harmRatio * (1 - centerRatio * inVocalBand * 0.85) + 0.08;
      }

      const wSum = wBass + wDrums + wVocals + wOther + 1e-9;
      maskB[k] = wBass / wSum;
      maskD[k] = wDrums / wSum;
      maskV[k] = wVocals / wSum;
      maskO[k] = wOther / wSum;
    }

    overlapAdd(vocL, vocR, maskV, start);
    overlapAdd(drmL, drmR, maskD, start);
    overlapAdd(basL, basR, maskB, start);
    overlapAdd(othL, othR, maskO, start);

    if (f % 80 === 0) {
      onProgress?.(35 + Math.round((f / numFrames) * 65));
      await yieldFrame();
    }
  }

  onProgress?.(100);
  return {
    vocals: vocalsBuf,
    drums: drumsBuf,
    bass: bassBuf,
    other: otherBuf,
  };
}

/**
 * Checks if a local Python Demucs AI server is running and reachable.
 */
export async function checkDemucsServer(serverUrl: string): Promise<{
  ok: boolean;
  model?: string;
  device?: string;
  error?: string;
}> {
  try {
    const clean = serverUrl.replace(/\/+$/, '');
    const res = await fetch(`${clean}/health`, { method: 'GET' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { model?: string; device?: string };
    return { ok: true, model: data.model ?? 'htdemucs', device: data.device ?? 'cpu' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Connection refused',
    };
  }
}

/**
 * Sends audio to a local Demucs AI backend (`server/demucs_server.py`)
 * and decodes the 4 AI-separated stems (vocals, drums, bass, other).
 */
export async function separateStemsDemucs(
  ctx: BaseAudioContext,
  source: AudioBuffer,
  serverUrl: string,
  modelName = 'htdemucs',
  onProgress?: (pct: number) => void
): Promise<StemBuffers> {
  const clean = serverUrl.replace(/\/+$/, '');
  onProgress?.(10);
  const wavBlob = encodeAudioBufferToWav(source);

  const form = new FormData();
  form.append('file', wavBlob, 'track.wav');
  form.append('model', modelName);

  onProgress?.(25);
  const res = await fetch(`${clean}/separate`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => `HTTP ${res.status}`);
    throw new Error(`Demucs server error: ${msg}`);
  }

  onProgress?.(75);
  const payload = (await res.json()) as {
    vocals: string;
    drums: string;
    bass: string;
    other: string;
  };

  const decodeBase64Wav = async (b64: string): Promise<AudioBuffer> => {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return ctx.decodeAudioData(bytes.buffer);
  };

  const [vocals, drums, bass, other] = await Promise.all([
    decodeBase64Wav(payload.vocals),
    decodeBase64Wav(payload.drums),
    decodeBase64Wav(payload.bass),
    decodeBase64Wav(payload.other),
  ]);

  onProgress?.(100);
  return { vocals, drums, bass, other };
}
