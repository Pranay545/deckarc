import { clampBpm } from "./bpm";
import type { CamelotKey } from "./types";

export const AUDIO_ANALYSIS_ENGINE = "arc-audio-v1";
const ANALYSIS_SAMPLE_RATE = 22_050;
const MAX_ANALYSIS_SECONDS = 180;

export type AnalysisStage = "decode" | "tempo" | "key" | "done";

export interface AnalysisProgress {
  stage: AnalysisStage;
  /** 0..1 */
  progress: number;
}

export interface AudioAnalysisResult {
  bpm: number;
  key: CamelotKey;
  durationSec: number;
  bpmConfidence: number;
  keyConfidence: number;
  engine: string;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface MonoSegment {
  samples: Float32Array;
  sampleRate: number;
}

function mixdownSegment(
  buffer: AudioBuffer,
  startSec: number,
  lengthSec: number,
  targetRate: number,
): MonoSegment {
  const sourceRate = buffer.sampleRate;
  const startFrame = Math.max(0, Math.floor(startSec * sourceRate));
  const frameCount = Math.max(
    1,
    Math.min(buffer.length - startFrame, Math.floor(lengthSec * sourceRate)),
  );
  const targetCount = Math.max(1, Math.floor((frameCount / sourceRate) * targetRate));
  const samples = new Float32Array(targetCount);
  const channelCount = Math.max(1, buffer.numberOfChannels);
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < channelCount; channel += 1) {
    channels.push(buffer.getChannelData(channel));
  }
  const ratio = sourceRate / targetRate;

  for (let index = 0; index < targetCount; index += 1) {
    const sourcePosition = startFrame + index * ratio;
    const lower = Math.floor(sourcePosition);
    const upper = Math.min(startFrame + frameCount - 1, lower + 1);
    const fraction = sourcePosition - lower;
    let sample = 0;
    for (const channel of channels) {
      const a = channel[lower] ?? 0;
      const b = channel[upper] ?? 0;
      sample += a + (b - a) * fraction;
    }
    samples[index] = sample / channelCount;
  }

  return { samples, sampleRate: targetRate };
}

interface FftResult {
  real: Float64Array;
  imaginary: Float64Array;
}

function fft(realInput: Float64Array, imaginaryInput: Float64Array): FftResult {
  const length = realInput.length;
  if (length === 0 || (length & (length - 1)) !== 0) {
    throw new Error("FFT input length must be a power of two.");
  }
  const real = Float64Array.from(realInput);
  const imaginary = Float64Array.from(imaginaryInput);

  let j = 0;
  for (let i = 1; i < length; i += 1) {
    let bit = length >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tempReal = real[i];
      real[i] = real[j];
      real[j] = tempReal;
      const tempImaginary = imaginary[i];
      imaginary[i] = imaginary[j];
      imaginary[j] = tempImaginary;
    }
  }

  for (let size = 2; size <= length; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const half = size >> 1;
    for (let start = 0; start < length; start += size) {
      for (let k = 0; k < half; k += 1) {
        const cosine = Math.cos(angle * k);
        const sine = Math.sin(angle * k);
        const evenIndex = start + k;
        const oddIndex = start + k + half;
        const oddReal = real[oddIndex] * cosine - imaginary[oddIndex] * sine;
        const oddImaginary = real[oddIndex] * sine + imaginary[oddIndex] * cosine;
        const evenReal = real[evenIndex];
        const evenImaginary = imaginary[evenIndex];
        real[evenIndex] = evenReal + oddReal;
        imaginary[evenIndex] = evenImaginary + oddImaginary;
        real[oddIndex] = evenReal - oddReal;
        imaginary[oddIndex] = evenImaginary - oddImaginary;
      }
    }
  }

  return { real, imaginary };
}

export interface TempoEstimate {
  bpm: number;
  confidence: number;
}

/**
 * Onset-envelope autocorrelation tempo estimate.
 * Folds the result into an 80–180 BPM working range; half/double-time mixing is
 * handled separately by the scoring engine.
 */
export function detectBpmFromSamples(
  samples: Float32Array,
  sampleRate: number,
): TempoEstimate {
  const frameSize = 1024;
  const hop = 512;
  const frameRate = sampleRate / hop;
  const frameCount = Math.floor((samples.length - frameSize) / hop);
  if (frameCount < 24) return { bpm: 120, confidence: 0 };

  const energy = new Float64Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    let sum = 0;
    const offset = frame * hop;
    for (let i = 0; i < frameSize; i += 1) {
      const sample = samples[offset + i] ?? 0;
      sum += sample * sample;
    }
    energy[frame] = Math.sqrt(sum / frameSize);
  }

  // Positive first difference reveals attacks; a moving average removes slow drift.
  const onset = new Float64Array(frameCount);
  const window = Math.max(8, Math.round(frameRate * 0.8));
  for (let frame = 1; frame < frameCount; frame += 1) {
    let localMean = 0;
    let count = 0;
    for (
      let cursor = Math.max(0, frame - window);
      cursor < Math.min(frameCount, frame + window);
      cursor += 1
    ) {
      localMean += energy[cursor] ?? 0;
      count += 1;
    }
    localMean /= Math.max(1, count);
    onset[frame] = Math.max(0, (energy[frame] ?? 0) - (energy[frame - 1] ?? 0) - localMean * 0.02);
  }

  const minLag = Math.max(4, Math.floor((60 * frameRate) / 190));
  const maxLag = Math.min(frameCount - 4, Math.ceil((60 * frameRate) / 70));
  const correlations: Array<{ lag: number; score: number }> = [];

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let numerator = 0;
    let energyA = 0;
    let energyB = 0;
    const limit = frameCount - lag;
    for (let index = 0; index < limit; index += 1) {
      const a = onset[index] ?? 0;
      const b = onset[index + lag] ?? 0;
      numerator += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const denominator = Math.sqrt(energyA * energyB);
    const score = denominator > 0 ? numerator / denominator : 0;
    correlations.push({ lag, score });
  }

  if (correlations.length === 0) return { bpm: 120, confidence: 0 };
  correlations.sort((a, b) => b.score - a.score);
  const best = correlations[0];
  if (!best) return { bpm: 120, confidence: 0 };

  let refinedLag = best.lag;
  const previous = correlations.find((entry) => entry.lag === best.lag - 1);
  const next = correlations.find((entry) => entry.lag === best.lag + 1);
  if (previous && next) {
    const denominator = previous.score - 2 * best.score + next.score;
    if (Math.abs(denominator) > 1e-9) {
      const offset = (0.5 * (previous.score - next.score)) / denominator;
      refinedLag = best.lag + Math.max(-0.5, Math.min(0.5, offset));
    }
  }

  let bpm = (60 * frameRate) / refinedLag;
  while (bpm < 80) bpm *= 2;
  while (bpm > 180) bpm /= 2;

  const second = correlations.find((entry) => Math.abs(entry.lag - best.lag) > 1);
  const separation = second ? Math.max(0, best.score - second.score) : best.score;
  const confidence = Math.min(1, Math.max(0, best.score * 0.65 + separation * 1.5));

  return {
    bpm: Math.round(clampBpm(bpm) * 10) / 10,
    confidence: Math.round(confidence * 100) / 100,
  };
}

const MAJOR_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
const MINOR_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];

const MINOR_ROOT_TO_CAMELOT: Record<number, CamelotKey> = {
  8: "1A",
  3: "2A",
  10: "3A",
  5: "4A",
  0: "5A",
  7: "6A",
  2: "7A",
  9: "8A",
  4: "9A",
  11: "10A",
  6: "11A",
  1: "12A",
};

const MAJOR_ROOT_TO_CAMELOT: Record<number, CamelotKey> = {
  11: "1B",
  6: "2B",
  1: "3B",
  8: "4B",
  3: "5B",
  10: "6B",
  5: "7B",
  0: "8B",
  7: "9B",
  2: "10B",
  9: "11B",
  4: "12B",
};

function pearson(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < length; i += 1) {
    meanA += a[i] ?? 0;
    meanB += b[i] ?? 0;
  }
  meanA /= Math.max(1, length);
  meanB /= Math.max(1, length);
  let numerator = 0;
  let varianceA = 0;
  let varianceB = 0;
  for (let i = 0; i < length; i += 1) {
    const da = (a[i] ?? 0) - meanA;
    const db = (b[i] ?? 0) - meanB;
    numerator += da * db;
    varianceA += da * da;
    varianceB += db * db;
  }
  const denominator = Math.sqrt(varianceA * varianceB);
  return denominator > 0 ? numerator / denominator : 0;
}

export interface KeyEstimate {
  key: CamelotKey;
  confidence: number;
  rootPitchClass: number;
  mode: "major" | "minor";
}

/** Krumhansl-style chroma profiling over a chromagram of spectral peaks. */
export function detectKeyFromSamples(
  samples: Float32Array,
  sampleRate: number,
): KeyEstimate {
  const fftSize = 4096;
  const hop = 4096;
  const frameLimit = Math.min(
    Math.floor(samples.length / hop),
    Math.floor((sampleRate * 75) / hop),
  );
  if (frameLimit < 4) {
    return {
      key: "8A",
      confidence: 0,
      rootPitchClass: 9,
      mode: "minor",
    };
  }

  const chroma = new Array<number>(12).fill(0);
  const hann = new Float64Array(fftSize);
  for (let i = 0; i < fftSize; i += 1) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (fftSize - 1));
  }

  for (let frame = 0; frame < frameLimit; frame += 1) {
    const real = new Float64Array(fftSize);
    const imaginary = new Float64Array(fftSize);
    let mean = 0;
    const offset = frame * hop;
    for (let i = 0; i < fftSize; i += 1) {
      mean += samples[offset + i] ?? 0;
    }
    mean /= fftSize;
    for (let i = 0; i < fftSize; i += 1) {
      real[i] = ((samples[offset + i] ?? 0) - mean) * hann[i];
    }

    const transformed = fft(real, imaginary);
    const magnitudes = new Float64Array(fftSize / 2);
    let maxMagnitude = 0;
    for (let bin = 1; bin < fftSize / 2; bin += 1) {
      const magnitude = Math.hypot(
        transformed.real[bin] ?? 0,
        transformed.imaginary[bin] ?? 0,
      );
      magnitudes[bin] = magnitude;
      if (magnitude > maxMagnitude) maxMagnitude = magnitude;
    }

    const threshold = maxMagnitude * 0.008;
    for (let bin = 2; bin < fftSize / 2 - 1; bin += 1) {
      const magnitude = magnitudes[bin] ?? 0;
      if (
        magnitude < threshold ||
        magnitude < (magnitudes[bin - 1] ?? 0) ||
        magnitude < (magnitudes[bin + 1] ?? 0)
      ) {
        continue;
      }
      const frequency = (bin * sampleRate) / fftSize;
      if (frequency < 55 || frequency > 5000) continue;
      const midi = 69 + 12 * Math.log2(frequency / 440);
      const rounded = Math.round(midi);
      if (rounded < 24 || rounded > 108) continue;
      const pitchClass = ((rounded % 12) + 12) % 12;
      chroma[pitchClass] = (chroma[pitchClass] ?? 0) + magnitude * magnitude;
    }
  }

  const total = chroma.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return {
      key: "8A",
      confidence: 0,
      rootPitchClass: 9,
      mode: "minor",
    };
  }
  const normalised = chroma.map((value) => value / total);

  let bestScore = -2;
  let bestRoot = 9;
  let bestMode: "major" | "minor" = "minor";
  let secondScore = -2;

  for (let root = 0; root < 12; root += 1) {
    for (const mode of ["major", "minor"] as const) {
      const profile = mode === "major" ? MAJOR_PROFILE : MINOR_PROFILE;
      const rotated = profile.map((_, index) => profile[(index - root + 12) % 12] ?? 0);
      const score = pearson(normalised, rotated);
      if (score > bestScore) {
        secondScore = bestScore;
        bestScore = score;
        bestRoot = root;
        bestMode = mode;
      } else if (score > secondScore) {
        secondScore = score;
      }
    }
  }

  const key =
    bestMode === "minor"
      ? MINOR_ROOT_TO_CAMELOT[bestRoot] ?? "8A"
      : MAJOR_ROOT_TO_CAMELOT[bestRoot] ?? "8B";

  const separation = bestScore - secondScore;
  const confidence = Math.min(
    1,
    Math.max(0, bestScore * 0.7 + separation * 1.2),
  );

  return {
    key,
    confidence: Math.round(confidence * 100) / 100,
    rootPitchClass: bestRoot,
    mode: bestMode,
  };
}

export async function analyseAudioFile(
  file: File,
  onProgress?: (progress: AnalysisProgress) => void,
): Promise<AudioAnalysisResult> {  if (typeof window === "undefined") {
    throw new Error("Audio analysis requires a browser environment.");
  }
  const AudioContextConstructor =
    window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
  if (!AudioContextConstructor) {
    throw new Error("This browser does not support Web Audio analysis.");
  }

  onProgress?.({ stage: "decode", progress: 0.05 });
  const context = new AudioContextConstructor();
  try {
    const fileBuffer = await file.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(fileBuffer.slice(0));
    onProgress?.({ stage: "decode", progress: 0.35 });

    const durationSec = audioBuffer.duration;
    const startSec = Math.min(Math.max(0, durationSec * 0.08), 30);
    const analysisLength = Math.min(
      Math.max(1, durationSec - startSec),
      MAX_ANALYSIS_SECONDS,
    );
    const mono = mixdownSegment(
      audioBuffer,
      startSec,
      analysisLength,
      ANALYSIS_SAMPLE_RATE,
    );

    onProgress?.({ stage: "tempo", progress: 0.45 });
    const tempo = detectBpmFromSamples(mono.samples, mono.sampleRate);

    onProgress?.({ stage: "key", progress: 0.72 });
    const key = detectKeyFromSamples(mono.samples, mono.sampleRate);

    onProgress?.({ stage: "done", progress: 1 });

    return {
      bpm: tempo.bpm,
      key: key.key,
      durationSec: Math.round(durationSec * 10) / 10,
      bpmConfidence: tempo.confidence,
      keyConfidence: key.confidence,
      engine: AUDIO_ANALYSIS_ENGINE,
    };
  } finally {
    try {
      await context.close();
    } catch {
      // Closing an already-closed context is harmless.
    }
  }
}

/** Helper for tests/debug: map a detected pitch class + mode back to Camelot. */
export function camelotFromPitchClass(
  pitchClass: number,
  mode: "major" | "minor",
): CamelotKey | null {
  const normalised = ((Math.round(pitchClass) % 12) + 12) % 12;
  if (mode === "minor") return MINOR_ROOT_TO_CAMELOT[normalised] ?? null;
  return MAJOR_ROOT_TO_CAMELOT[normalised] ?? null;
}

/**
 * Metadata-only fallback used when decodeAudioData fails (unsupported codec,
 * corrupt file, or an aggressive browser policy). Never keeps an object alive.
 */
export function readAudioDuration(url: string, timeoutMs = 8000): Promise<number | null> {
  if (typeof Audio === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const audio = new Audio();
    let settled = false;
    const finish = (value: number | null): void => {
      if (settled) return;
      settled = true;
      audio.removeAttribute("src");
      audio.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    audio.preload = "metadata";
    audio.addEventListener("loadedmetadata", () => {
      window.clearTimeout(timer);
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
    });
    audio.addEventListener("error", () => {
      window.clearTimeout(timer);
      finish(null);
    });
    audio.src = url;
  });
}

