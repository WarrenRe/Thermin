
import React, { useState, useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useXR } from '@react-three/xr';
import { useThereminAudio } from '../hooks/useThereminAudio';
import { getNoteFromFreq } from '../utils/notes';
import { NOTE_COLORS } from '../constants';
import { ThereminModel } from './ThereminModel';
import { WaveformVisualizer } from './WaveformVisualizer';

export function ThereminScene() {
    const { 
        analyserNode, 
        isMuted, 
        toggleMute, 
        updatePitch, 
        updateVolume, 
        volume,
        setWaveform, 
        waveform,
        filterFreq,
        updateFilter,
        delayMix,
        updateDelay
    } = useThereminAudio();

    const [note, setNote] = useState('--');
    
    // SAFE SELECTOR: Added ?? [] to prevent "Cannot read properties of undefined (reading 'find')"
    const inputSources = useXR((state) => state.inputSources ?? []);
    const rightHand = inputSources.find((s) => s.inputSource.handedness === 'right');
    const leftHand = inputSources.find((s) => s.inputSource.handedness === 'left');

    const pitchRef = useRef<THREE.Object3D>(null);
    const volumeRef = useRef<THREE.Object3D>(null);
    const spotLightRef = useRef<THREE.SpotLight>(null);
    const topDownLightRef = useRef<THREE.SpotLight>(null);
    const bgRef = useRef<THREE.Color>(null);

    const noteColor = useMemo(() => {
        const key = note.length > 2 ? note.slice(0, -1) : note;
        return NOTE_COLORS[key] || '#ffffff';
    }, [note]);

    const audioData = useMemo(() => new Uint8Array(128), []);

    useFrame((state) => {
        // Smoothly lerp camera when NOT in XR
        if (!state.gl.xr.isPresenting) {
            state.camera.position.lerp(new THREE.Vector3(0, 1.6, 1.2), 0.05);
            state.camera.lookAt(0, 0.9, -0.4);
        }

        if (isMuted) return;

        let pVal = 0.2;
        let vVal = 0.8;

        if (!state.gl.xr.isPresenting) {
            pVal = (state.mouse.x + 1) / 2;
            vVal = (state.mouse.y + 1) / 2;
        } else {
            // Right Hand Interaction (Pitch)
            if (rightHand) {
                const pos = rightHand.hand?.joints?.['index-finger-tip']?.position || rightHand.controller?.position;
                if (pos && pitchRef.current) {
                    const worldPos = new THREE.Vector3();
                    pitchRef.current.getWorldPosition(worldPos);
                    const dist = pos.distanceTo(worldPos);
                    const normalizedDist = THREE.MathUtils.clamp((dist - 0.05) / 0.5, 0, 1);
                    pVal = Math.pow(1.0 - normalizedDist, 1.5);
                }
            }
            // Left Hand Interaction (Volume)
            if (leftHand) {
                const pos = leftHand.hand?.joints?.['index-finger-tip']?.position || leftHand.controller?.position;
                if (pos && volumeRef.current) {
                    const worldPos = new THREE.Vector3();
                    volumeRef.current.getWorldPosition(worldPos);
                    const dist = pos.distanceTo(worldPos);
                    const normalizedDist = THREE.MathUtils.clamp(dist / 0.45, 0, 1);
                    vVal = Math.pow(normalizedDist, 2.0);
                }
            }
        }

        updatePitch(pVal);
        updateVolume(vVal);

        const freq = 100 + (pVal * 2000);
        const n = getNoteFromFreq(freq);
        if (n !== note) setNote(n);

        // Visual feedback based on audio frequency
        if (analyserNode && spotLightRef.current) {
            analyserNode.getByteFrequencyData(audioData);
            let avg = 0;
            for(let i=0; i<audioData.length; i++) avg += audioData[i];
            avg /= audioData.length;
            
            const pulse = (avg / 128) * 4;
            spotLightRef.current.intensity = THREE.MathUtils.lerp(spotLightRef.current.intensity, 1 + pulse, 0.1);
            spotLightRef.current.color.lerp(new THREE.Color(noteColor), 0.1);
            
            if (bgRef.current) {
                const targetBG = new THREE.Color('#080808').lerp(new THREE.Color(noteColor), 0.02);
                bgRef.current.lerp(targetBG, 0.05);
            }
        }
    });

    return (
        <group>
            <color attach="background" args={['#080808']} ref={bgRef} />
            <fog attach="fog" args={['#080808', 1, 15]} />
            
            {/* Global Atmosphere */}
            <ambientLight intensity={0.6} color="#fff8e1" />
            <pointLight position={[2, 4, 2]} intensity={5} color="#4c1d95" />
            
            <spotLight 
                ref={topDownLightRef}
                position={[0, 6, -0.5]} 
                target-position={[0, 0.85, -0.4]}
                angle={0.5} 
                penumbra={1} 
                intensity={25} 
                color="#ffffff"
                castShadow
            />

            <spotLight 
                ref={spotLightRef}
                position={[0, 3, 3]} 
                angle={0.8} 
                penumbra={1} 
                intensity={3} 
                color="#9333ea"
            />

            {/* Main Instrument Cluster */}
            <group position={[0, 0.85, -0.4]} scale={0.7}>
                <ThereminModel 
                    isMuted={isMuted}
                    toggleMute={toggleMute}
                    waveform={waveform}
                    setWaveform={setWaveform}
                    filterVal={filterFreq}
                    onFilterChange={updateFilter}
                    delayVal={delayMix}
                    onDelayChange={updateDelay}
                    volume={volume}
                    onVolumeChange={updateVolume}
                />
                
                <WaveformVisualizer analyser={analyserNode} color={noteColor} />

                {/* Sensor Zones */}
                <mesh visible={false} ref={pitchRef} position={[-0.55, 0.4, 0]}>
                    <cylinderGeometry args={[0.2, 0.2, 0.8]}/>
                </mesh>
                <mesh visible={false} ref={volumeRef} position={[0.55, 0, 0]}>
                    <sphereGeometry args={[0.35]}/>
                </mesh>
            </group>

            {/* Physical Floor Reference */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
                <planeGeometry args={[50, 50]} />
                <meshStandardMaterial color="#050505" roughness={0.9} metalness={0.1} />
            </mesh>
            <gridHelper args={[30, 30, '#111', '#080808']} position={[0, 0, 0]} />
        </group>
    );
}

export function ThereminUI({ onEnterVR }: { onEnterVR: () => void }) {
    return (
        <div className="w-full h-full flex flex-col items-center justify-between py-12 px-10">
            <div className="text-center">
                <p className="text-[10px] font-black tracking-[0.6em] text-purple-400 uppercase mb-2 animate-pulse">Immersive Audio Engine</p>
                <h1 className="text-5xl font-black text-white italic tracking-tighter uppercase drop-shadow-2xl">Ether-Hands</h1>
            </div>

            <div className="flex flex-col items-center gap-4">
                <p className="text-white/40 text-[10px] uppercase tracking-[0.3em]">Sensors Active</p>
                <button 
                    onClick={(e) => {
                        e.preventDefault();
                        onEnterVR();
                    }}
                    className="px-12 py-5 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-full shadow-[0_10px_40px_rgba(126,34,206,0.4)] transition-all hover:scale-105 active:scale-95 pointer-events-auto uppercase text-xs tracking-widest border border-white/20 backdrop-blur-md"
                >
                    Enter Immersive VR
                </button>
            </div>
        </div>
    );
}
