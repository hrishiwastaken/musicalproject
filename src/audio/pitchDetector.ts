import { PitchReading } from "../types/music";
import { freqToMidiFloat, midiToLabel } from "./musicTheory";

/**
 * Autocorrelation pitch detector tuned for human singing voices (75 Hz - 1100 Hz).
 */
export function detectPitch(
  buffer: Float32Array,
  sampleRate: number
): PitchReading | null {
  const size = buffer.length;
  let sumSq = 0;
  for (let i = 0; i < size; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / size);
  if (rms < 0.015) {
    return null;
  }

  const minPeriod = Math.floor(sampleRate / 1100);
  const maxPeriod = Math.min(Math.floor(sampleRate / 75), Math.floor(size / 2));

  let bestPeriod = -1;
  let bestCorr = 0;

  const correlations = new Float32Array(maxPeriod + 2);

  for (let lag = minPeriod; lag <= maxPeriod; lag++) {
    let cross = 0;
    let energyA = 0;
    let energyB = 0;
    const limit = size - lag;
    for (let i = 0; i < limit; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      cross += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const denom = Math.sqrt(energyA * energyB);
    const norm = denom > 0 ? cross / denom : 0;
    correlations[lag] = norm;
    if (norm > bestCorr) {
      bestCorr = norm;
      bestPeriod = lag;
    }
  }

  if (bestPeriod <= 0 || bestCorr < 0.82) {
    return null;
  }

  // Parabolic interpolation around bestPeriod for sub-cent precision
  const prev = correlations[bestPeriod - 1] ?? bestCorr;
  const curr = correlations[bestPeriod];
  const next = correlations[bestPeriod + 1] ?? bestCorr;
  const denom = 2 * (prev - 2 * curr + next);
  const shift = denom !== 0 ? (prev - next) / denom : 0;
  const refinedPeriod = bestPeriod + Math.max(-0.5, Math.min(0.5, shift));

  const freq = sampleRate / refinedPeriod;
  if (!Number.isFinite(freq) || freq < 70 || freq > 1150) {
    return null;
  }

  const midiFloat = freqToMidiFloat(freq);
  const midiNearest = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midiNearest) * 100);
  const { noteName, octave } = midiToLabel(midiNearest);

  return {
    freq,
    clarity: bestCorr,
    rms,
    noteName,
    octave,
    cents,
    midiFloat,
    midiNearest,
  };
}
