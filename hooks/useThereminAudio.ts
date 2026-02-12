
import { useState, useRef, useEffect, useCallback } from 'react';
import { Waveform } from '../types';

const BASE_FREQ = 100;
const PITCH_RANGE = 2000;

export const useThereminAudio = () => {
    const audioCtxRef = useRef<AudioContext | null>(null);
    const oscRef = useRef<OscillatorNode | null>(null);
    const filterRef = useRef<BiquadFilterNode | null>(null);
    const delayRef = useRef<DelayNode | null>(null);
    const delayFeedbackRef = useRef<GainNode | null>(null);
    const masterGainRef = useRef<GainNode | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    
    const [isMuted, setIsMuted] = useState(true);
    const [waveform, setWaveform] = useState<Waveform>(Waveform.SINE);
    const [filterFreq, setFilterFreq] = useState(2000); // 0.0 to 1.0 internally mapped to 100-5000
    const [delayMix, setDelayMix] = useState(0); // 0.0 to 1.0
    const [volume, setVolume] = useState(0.8); // 0.0 to 1.0

    const initialize = useCallback(() => {
        if (audioCtxRef.current) return;

        const context = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = context;

        oscRef.current = context.createOscillator();
        oscRef.current.type = 'sine';
        oscRef.current.frequency.value = BASE_FREQ;

        filterRef.current = context.createBiquadFilter();
        filterRef.current.type = 'lowpass';
        filterRef.current.frequency.value = filterFreq;

        delayRef.current = context.createDelay(1.0);
        delayRef.current.delayTime.value = 0.3;
        
        delayFeedbackRef.current = context.createGain();
        delayFeedbackRef.current.gain.value = 0; 

        masterGainRef.current = context.createGain();
        masterGainRef.current.gain.value = 0;

        analyserRef.current = context.createAnalyser();
        analyserRef.current.fftSize = 256;

        oscRef.current.connect(filterRef.current);
        filterRef.current.connect(masterGainRef.current);
        
        filterRef.current.connect(delayRef.current);
        delayRef.current.connect(delayFeedbackRef.current);
        delayFeedbackRef.current.connect(delayRef.current);
        delayRef.current.connect(masterGainRef.current);

        masterGainRef.current.connect(analyserRef.current);
        analyserRef.current.connect(context.destination);

        oscRef.current.start();
    }, [filterFreq]);

    const toggleMute = useCallback(() => {
        if (!audioCtxRef.current) initialize();
        if (audioCtxRef.current?.state === 'suspended') audioCtxRef.current.resume();
        setIsMuted(prev => !prev);
    }, [initialize]);

    useEffect(() => {
        if (!masterGainRef.current || !audioCtxRef.current) return;
        const target = isMuted ? 0 : volume;
        masterGainRef.current.gain.setTargetAtTime(target, audioCtxRef.current.currentTime, 0.05);
    }, [isMuted, volume]);

    const updatePitch = useCallback((val: number) => {
        if (!oscRef.current || !audioCtxRef.current) return;
        const freq = BASE_FREQ + (val * PITCH_RANGE);
        oscRef.current.frequency.setTargetAtTime(freq, audioCtxRef.current.currentTime, 0.05);
    }, []);

    const updateVolume = useCallback((val: number) => {
        // Enforce 0.1 steps
        const stepped = Math.round(val * 10) / 10;
        setVolume(stepped);
    }, []);

    const updateFilter = useCallback((normVal: number) => {
        // Input is 0.0 - 1.0 normalized
        const stepped = Math.round(normVal * 10) / 10;
        const freq = 100 + (stepped * 4900);
        setFilterFreq(freq);
        if (filterRef.current && audioCtxRef.current) {
            filterRef.current.frequency.setTargetAtTime(freq, audioCtxRef.current.currentTime, 0.1);
        }
    }, []);

    const updateDelay = useCallback((mix: number) => {
        const stepped = Math.round(mix * 10) / 10;
        setDelayMix(stepped);
        if (delayFeedbackRef.current && audioCtxRef.current) {
            delayFeedbackRef.current.gain.setTargetAtTime(stepped * 0.6, audioCtxRef.current.currentTime, 0.1);
        }
    }, []);

    useEffect(() => {
        if (!oscRef.current) return;
        oscRef.current.type = waveform === Waveform.SLEWED ? 'triangle' : (waveform as OscillatorType);
    }, [waveform]);

    return {
        analyserNode: analyserRef.current,
        isMuted,
        toggleMute,
        updatePitch,
        updateVolume,
        volume,
        waveform,
        setWaveform,
        filterFreq,
        updateFilter,
        delayMix,
        updateDelay
    };
};
