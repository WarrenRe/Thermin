import { useState, useRef, useEffect, useCallback } from 'react';
import { ScaleMode, Waveform } from '../types';
import { getNoteInfoFromFreq, normalizedToFrequency } from '../utils/notes';

export interface ThereminAudioEngine {
  analyserNode: AnalyserNode | null;
  isAudioActive: boolean;
  isMuted: boolean;
  unlockAudio: () => void;
  toggleMute: () => void;
  setProximityAudio: (pitchNorm: number, volumeNorm: number) => {
    frequency: number;
    note: string;
    cents: number;
    color: string;
  };
  waveform: Waveform;
  setWaveform: (w: Waveform) => void;
  scaleMode: ScaleMode;
  setScaleMode: (s: ScaleMode) => void;
  filterNorm: number;
  setFilterNorm: (v: number) => void;
  delayMix: number;
  setDelayMix: (v: number) => void;
  vibratoDepth: number;
  setVibratoDepth: (v: number) => void;
  masterVolume: number;
  setMasterVolume: (v: number) => void;
}

const HARMONIC_RATIOS: Record<Waveform, { main: OscillatorType; overtoneGain: number; overtoneMult: number }> = {
  [Waveform.CLASSIC]: { main: 'sine', overtoneGain: 0.16, overtoneMult: 2.0 },
  [Waveform.ETHER]: { main: 'triangle', overtoneGain: 0.09, overtoneMult: 2.0 },
  [Waveform.ANALOG]: { main: 'sawtooth', overtoneGain: 0.05, overtoneMult: 0.5 },
  [Waveform.PULSE]: { main: 'square', overtoneGain: 0.06, overtoneMult: 2.0 },
};

export const useThereminAudio = (): ThereminAudioEngine => {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mainOscRef = useRef<OscillatorNode | null>(null);
  const overtoneOscRef = useRef<OscillatorNode | null>(null);
  const overtoneGainRef = useRef<GainNode | null>(null);
  const vibratoLfoRef = useRef<OscillatorNode | null>(null);
  const vibratoGainRef = useRef<GainNode | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const delayRef = useRef<DelayNode | null>(null);
  const delayFeedbackRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const [isAudioActive, setIsAudioActive] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [waveform, setWaveform] = useState<Waveform>(Waveform.CLASSIC);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('free');
  const [filterNorm, setFilterNorm] = useState(0.62); // maps exponentially 220 Hz -> 6800 Hz
  const [delayMix, setDelayMix] = useState(0.22); // 0 -> 1 true dry/wet
  const [vibratoDepth, setVibratoDepth] = useState(0.35); // 0 -> 1 expressive shimmer
  const [masterVolume, setMasterVolume] = useState(0.75);

  const scaleModeRef = useRef<ScaleMode>(scaleMode);
  scaleModeRef.current = scaleMode;
  const waveformRef = useRef<Waveform>(waveform);
  waveformRef.current = waveform;
  const vibratoDepthRef = useRef<number>(vibratoDepth);
  vibratoDepthRef.current = vibratoDepth;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;

  const ensureAudioGraph = useCallback(() => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const profile = HARMONIC_RATIOS[waveformRef.current];

    const mainOsc = ctx.createOscillator();
    mainOsc.type = profile.main;
    mainOsc.frequency.value = 220;

    const overtoneOsc = ctx.createOscillator();
    overtoneOsc.type = 'sine';
    overtoneOsc.frequency.value = 220 * profile.overtoneMult;

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = profile.overtoneGain;

    // Expressive analog LFO vibrato (~5.4 Hz)
    const vibratoLfo = ctx.createOscillator();
    vibratoLfo.type = 'sine';
    vibratoLfo.frequency.value = 5.4;

    const vibratoGain = ctx.createGain();
    vibratoGain.gain.value = 2.2;
    vibratoLfo.connect(vibratoGain);
    vibratoGain.connect(mainOsc.frequency);
    vibratoGain.connect(overtoneOsc.frequency);

    // Warm resonant low-pass filter ("Glow")
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.3;
    filter.frequency.value = 220 * Math.pow(6800 / 220, filterNorm);

    // Real-time hand-controlled amplitude envelope (60fps smooth)
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;

    // True Dry/Wet Echo Delay (0 wet when delayMix === 0)
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;

    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = delayMix * 0.48;

    const wetGain = ctx.createGain();
    wetGain.gain.value = delayMix * 0.55;

    // Safety dynamics compressor so headset audio never clips
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;

    // Routing
    mainOsc.connect(filter);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(filter);

    filter.connect(voiceGain);

    voiceGain.connect(dryGain);
    dryGain.connect(compressor);

    voiceGain.connect(delay);
    delay.connect(delayFeedback);
    delayFeedback.connect(delay);
    delay.connect(wetGain);
    wetGain.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    mainOsc.start();
    overtoneOsc.start();
    vibratoLfo.start();

    mainOscRef.current = mainOsc;
    overtoneOscRef.current = overtoneOsc;
    overtoneGainRef.current = overtoneGain;
    vibratoLfoRef.current = vibratoLfo;
    vibratoGainRef.current = vibratoGain;
    filterRef.current = filter;
    voiceGainRef.current = voiceGain;
    dryGainRef.current = dryGain;
    delayRef.current = delay;
    delayFeedbackRef.current = delayFeedback;
    wetGainRef.current = wetGain;
    masterGainRef.current = masterGain;
    setAnalyserNode(analyser);
    setIsAudioActive(true);

    return ctx;
  }, [delayMix, filterNorm]);

  const unlockAudio = useCallback(() => {
    const ctx = ensureAudioGraph();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    setIsMuted(false);
  }, [ensureAudioGraph]);

  const toggleMute = useCallback(() => {
    const ctx = ensureAudioGraph();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    setIsMuted((prev) => !prev);
  }, [ensureAudioGraph]);

  // Sync master gain when mute or masterVolume changes
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master) return;
    const target = isMuted ? 0 : masterVolume * 0.55;
    master.gain.setTargetAtTime(target, ctx.currentTime, 0.035);
  }, [isMuted, masterVolume, isAudioActive]);

  // Sync waveform profile
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const mainOsc = mainOscRef.current;
    const overtoneGain = overtoneGainRef.current;
    if (!ctx || !mainOsc || !overtoneGain) return;
    const profile = HARMONIC_RATIOS[waveform];
    mainOsc.type = profile.main;
    overtoneGain.gain.setTargetAtTime(profile.overtoneGain, ctx.currentTime, 0.05);
  }, [waveform]);

  // Sync filter cutoff ("Glow")
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const filter = filterRef.current;
    if (!ctx || !filter) return;
    const cutoff = 220 * Math.pow(6800 / 220, Math.max(0, Math.min(1, filterNorm)));
    filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.04);
  }, [filterNorm]);

  // Sync true dry/wet delay ("Echo")
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const fb = delayFeedbackRef.current;
    const wet = wetGainRef.current;
    if (!ctx || !fb || !wet) return;
    const clamped = Math.max(0, Math.min(1, delayMix));
    fb.gain.setTargetAtTime(clamped * 0.5, ctx.currentTime, 0.05);
    wet.gain.setTargetAtTime(clamped * 0.58, ctx.currentTime, 0.05);
  }, [delayMix]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      try {
        mainOscRef.current?.stop();
        overtoneOscRef.current?.stop();
        vibratoLfoRef.current?.stop();
        audioCtxRef.current?.close().catch(() => {});
      } catch {
        // ignore close errors
      }
      audioCtxRef.current = null;
    };
  }, []);

  // Zero-re-render 60fps audio update driven by hand/controller proximity
  const setProximityAudio = useCallback((pitchNorm: number, volumeNorm: number) => {
    const clampedPitch = Math.max(0, Math.min(1, pitchNorm));
    const clampedVol = Math.max(0, Math.min(1, volumeNorm));
    const frequency = normalizedToFrequency(clampedPitch, scaleModeRef.current);
    const info = getNoteInfoFromFreq(frequency);

    const ctx = audioCtxRef.current;
    const mainOsc = mainOscRef.current;
    const overtoneOsc = overtoneOscRef.current;
    const vibratoGain = vibratoGainRef.current;
    const voiceGain = voiceGainRef.current;

    if (ctx && mainOsc && overtoneOsc && vibratoGain && voiceGain) {
      const now = ctx.currentTime;
      const profile = HARMONIC_RATIOS[waveformRef.current];
      const glideTau = scaleModeRef.current === 'free' ? 0.022 : 0.032;

      mainOsc.frequency.setTargetAtTime(frequency, now, glideTau);
      overtoneOsc.frequency.setTargetAtTime(frequency * profile.overtoneMult, now, glideTau);

      // Vibrato scales musically with frequency (approx +/- 0% to 1.6%)
      const vibHz = frequency * 0.015 * vibratoDepthRef.current;
      vibratoGain.gain.setTargetAtTime(vibHz, now, 0.05);

      // Expressive exponential loudness curve for authentic theremin swells
      const expressiveAmp = isMutedRef.current ? 0 : Math.pow(clampedVol, 1.65);
      voiceGain.gain.setTargetAtTime(expressiveAmp, now, 0.028);
    }

    return {
      frequency,
      note: info.note,
      cents: info.cents,
      color: info.color,
    };
  }, []);

  return {
    analyserNode,
    isAudioActive,
    isMuted,
    unlockAudio,
    toggleMute,
    setProximityAudio,
    waveform,
    setWaveform,
    scaleMode,
    setScaleMode,
    filterNorm,
    setFilterNorm,
    delayMix,
    setDelayMix,
    vibratoDepth,
    setVibratoDepth,
    masterVolume,
    setMasterVolume,
  };
};
