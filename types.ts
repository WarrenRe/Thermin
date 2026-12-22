export enum Waveform {
  CLASSIC = 'classic',
  ETHER = 'ether',
  ANALOG = 'analog',
  PULSE = 'pulse',
}

export type ScaleMode = 'free' | 'pentatonic' | 'major' | 'dorian' | 'chromatic';

export interface ThereminTelemetry {
  frequency: number;
  note: string;
  cents: number;
  pitchNorm: number;
  volumeNorm: number;
  pitchDistMeters: number | null;
  volumeDistMeters: number | null;
  inputMode: 'xr-hands' | 'xr-controllers' | 'desktop' | 'touch';
  isActive: boolean;
}
