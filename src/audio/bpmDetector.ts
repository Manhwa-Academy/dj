export interface WaveformPeaks {
  peaks: Float32Array;
  lowPeaks: Float32Array;
  highPeaks: Float32Array;
}

/**
 * Extracts normalized overall, low-frequency, and high-frequency peaks
 * from an AudioBuffer for 3-band colored DJ waveform rendering.
 */
export function extractWaveformPeaks(
  buffer: AudioBuffer,
  numBuckets = 1600
): WaveformPeaks {
  const channelL = buffer.getChannelData(0);
  const channelR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : channelL;
  const totalSamples = buffer.length;
  const samplesPerBucket = Math.max(1, Math.floor(totalSamples / numBuckets));

  const peaks = new Float32Array(numBuckets);
  const lowPeaks = new Float32Array(numBuckets);
  const highPeaks = new Float32Array(numBuckets);

  // Simple 1-pole low-pass and high-pass state for fast band estimation
  let lp = 0;
  let prevSample = 0;
  const lpAlpha = 0.08;

  let maxPeak = 0.001;
  let maxLow = 0.001;
  let maxHigh = 0.001;

  for (let b = 0; b < numBuckets; b++) {
    const start = b * samplesPerBucket;
    const end = Math.min(totalSamples, start + samplesPerBucket);
    const step = Math.max(1, Math.floor((end - start) / 64));

    let peak = 0;
    let lowSum = 0;
    let highSum = 0;
    let count = 0;

    for (let i = start; i < end; i += step) {
      const s = (channelL[i] + channelR[i]) * 0.5;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;

      lp = lp + lpAlpha * (s - lp);
      const hp = s - prevSample;
      prevSample = s;

      lowSum += Math.abs(lp);
      highSum += Math.abs(hp);
      count++;
    }

    const lowAvg = count > 0 ? lowSum / count : 0;
    const highAvg = count > 0 ? highSum / count : 0;

    peaks[b] = peak;
    lowPeaks[b] = lowAvg;
    highPeaks[b] = highAvg;

    if (peak > maxPeak) maxPeak = peak;
    if (lowAvg > maxLow) maxLow = lowAvg;
    if (highAvg > maxHigh) maxHigh = highAvg;
  }

  for (let b = 0; b < numBuckets; b++) {
    peaks[b] = Math.min(1, peaks[b] / maxPeak);
    lowPeaks[b] = Math.min(1, lowPeaks[b] / maxLow);
    highPeaks[b] = Math.min(1, highPeaks[b] / maxHigh);
  }

  return { peaks, lowPeaks, highPeaks };
}

/**
 * Estimates track BPM using low-frequency energy onset detection
 * and tempo interval voting between 75 and 175 BPM.
 */
export function detectBpm(buffer: AudioBuffer): number {
  try {
    const sampleRate = buffer.sampleRate;
    const data = buffer.getChannelData(0);
    // Analyze up to first 60 seconds (skipping very quiet intro if needed)
    const maxSamples = Math.min(data.length, sampleRate * 60);
    const windowSize = Math.floor(sampleRate * 0.02); // 20ms frames -> 50 fps
    const hopSize = Math.floor(windowSize / 2); // 10ms hop -> 100 fps
    const frameRate = sampleRate / hopSize;

    const energies: number[] = [];
    let lp = 0;
    const alpha = 0.06;

    for (let i = 0; i + windowSize < maxSamples; i += hopSize) {
      let sum = 0;
      for (let j = 0; j < windowSize; j += 4) {
        lp = lp + alpha * (data[i + j] - lp);
        sum += lp * lp;
      }
      energies.push(sum);
    }

    if (energies.length < 200) return 124;

    // Onset novelty curve (positive half-wave rectified difference)
    const onsets = new Float32Array(energies.length);
    for (let i = 1; i < energies.length; i++) {
      const diff = energies[i] - energies[i - 1];
      onsets[i] = diff > 0 ? diff : 0;
    }

    // Autocorrelation across candidate BPMs (75..175)
    let bestBpm = 124;
    let bestScore = -1;

    for (let bpm = 75; bpm <= 175; bpm += 0.5) {
      const lag = Math.round((60 / bpm) * frameRate);
      if (lag <= 0 || lag >= onsets.length) continue;

      let score = 0;
      const limit = onsets.length - lag * 2;
      for (let i = 0; i < limit; i++) {
        score += onsets[i] * onsets[i + lag];
        // Slight weight for double-period stability
        score += 0.35 * onsets[i] * onsets[i + lag * 2];
      }

      // Slight preference around 105-145 BPM to avoid half/double-time errors
      const prior = 1 - Math.abs(bpm - 124) / 260;
      const weightedScore = score * prior;

      if (weightedScore > bestScore) {
        bestScore = weightedScore;
        bestBpm = bpm;
      }
    }

    return Math.round(bestBpm * 10) / 10;
  } catch {
    return 124;
  }
}
