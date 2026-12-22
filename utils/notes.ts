import { MAX_FREQ, MIN_FREQ, NOTE_COLORS, NOTE_NAMES, SCALE_OPTIONS } from '../constants';
import { ScaleMode } from '../types';

export function normalizedToFrequency(norm: number, scale: ScaleMode = 'free'): number {
  const clamped = Math.max(0, Math.min(1, norm));
  const rawFreq = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, clamped);
  if (scale === 'free') return rawFreq;

  const scaleDef = SCALE_OPTIONS.find((s) => s.id === scale);
  if (!scaleDef || !scaleDef.semitones) return rawFreq;

  const exactMidi = 69 + 12 * Math.log2(rawFreq / 440);
  const baseOctave = Math.floor(exactMidi / 12);
  let bestMidi = Math.round(exactMidi);
  let bestDiff = Infinity;

  for (let oct = baseOctave - 1; oct <= baseOctave + 1; oct++) {
    for (const semi of scaleDef.semitones) {
      const candidate = oct * 12 + semi;
      const diff = Math.abs(candidate - exactMidi);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestMidi = candidate;
      }
    }
  }

  return 440 * Math.pow(2, (bestMidi - 69) / 12);
}

export function getNoteInfoFromFreq(freq: number): { note: string; noteKey: string; cents: number; color: string } {
  if (!freq || freq <= 0 || !Number.isFinite(freq)) {
    return { note: '--', noteKey: 'C', cents: 0, color: '#22d3ee' };
  }
  const exactMidi = 69 + 12 * Math.log2(freq / 440);
  const nearestMidi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - nearestMidi) * 100);
  const noteIdx = ((nearestMidi % 12) + 12) % 12;
  const octave = Math.floor(nearestMidi / 12) - 1;
  const noteKey = NOTE_NAMES[noteIdx] || 'C';
  return {
    note: `${noteKey}${octave}`,
    noteKey,
    cents,
    color: NOTE_COLORS[noteKey] || '#22d3ee',
  };
}
