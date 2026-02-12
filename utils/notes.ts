
import { NOTE_NAMES } from '../constants';

export function getNoteFromFreq(freq: number): string {
    if (freq <= 0) return "--";
    const n = 12 * Math.log2(freq / 440);
    const index = (Math.round(n) % 12 + 12) % 12; // Ensure positive index
    const octave = Math.floor(n / 12) + 4;
    return (NOTE_NAMES[index] || "--") + octave;
}
