import { ScaleMode, Waveform } from './types';

export const NOTE_COLORS: Record<string, string> = {
  C: '#ff4d6d',
  'C#': '#ff7547',
  D: '#ffa62b',
  'D#': '#ffd166',
  E: '#e9ff70',
  F: '#38f29c',
  'F#': '#22d3ee',
  G: '#38bdf8',
  'G#': '#6366f1',
  A: '#a855f7',
  'A#': '#d946ef',
  B: '#f472b6',
};

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Musical 4-octave theremin range: C2 (65.41 Hz) -> C6 (1046.50 Hz)
export const MIN_FREQ = 65.41;
export const MAX_FREQ = 1046.5;

export const WAVEFORM_OPTIONS: { id: Waveform; label: string }[] = [
  { id: Waveform.CLASSIC, label: 'Classic' },
  { id: Waveform.ETHER, label: 'Ether' },
  { id: Waveform.ANALOG, label: 'Analog' },
  { id: Waveform.PULSE, label: 'Pulse' },
];

export const SCALE_OPTIONS: { id: ScaleMode; label: string; semitones: number[] | null }[] = [
  { id: 'free', label: 'Free (Classic)', semitones: null },
  { id: 'pentatonic', label: 'A Minor Pentatonic', semitones: [0, 2, 4, 7, 9] }, // A C D E G (C-based: 0,2,4,7,9 = C D E G A)
  { id: 'major', label: 'C Major', semitones: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'dorian', label: 'D Dorian', semitones: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'chromatic', label: 'Chromatic', semitones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

// Active capacitive sensing ranges (in meters)
export const PITCH_MIN_DIST_M = 0.04;
export const PITCH_MAX_DIST_M = 0.65;
export const VOLUME_MIN_DIST_M = 0.05;
export const VOLUME_MAX_DIST_M = 0.45;
