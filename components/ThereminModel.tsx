
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useTexture, Text } from '@react-three/drei';
import { TEXTURES } from '../constants';
import { Waveform } from '../types';

interface ThereminModelProps {
    isMuted: boolean;
    toggleMute: () => void;
    waveform: Waveform;
    setWaveform: (w: Waveform) => void;
    filterVal: number;
    onFilterChange: (val: number) => void;
    delayVal: number;
    onDelayChange: (val: number) => void;
    volume: number;
    onVolumeChange: (val: number) => void;
}

export const ThereminModel: React.FC<ThereminModelProps> = ({ 
    isMuted, 
    toggleMute,
    waveform,
    setWaveform,
    filterVal,
    onFilterChange,
    delayVal,
    onDelayChange,
    volume,
    onVolumeChange
}) => {
    const textures = useTexture(TEXTURES);
    
    useMemo(() => {
        Object.values(textures).forEach((t: any) => {
            if (t instanceof THREE.Texture) {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.anisotropy = 16;
            }
        });
    }, [textures]);

    // Normalized values for UI mapping (0.0 to 1.0)
    const normFilter = (filterVal - 100) / 4900;
    const normDelay = delayVal;
    const normVolume = volume;

    const handleStep = (current: number, updater: (val: number) => void) => {
        // Enforce discrete 0.1 steps, wrapping back to 0 after 1.0
        const currentSteps = Math.round(current * 10);
        const nextSteps = (currentSteps + 1) % 11;
        updater(nextSteps / 10);
    };

    return (
        <group scale={0.5} rotation={[0, Math.PI, 0]}>
            {/* Main Chassis - High-End Lacquered Wood Finish */}
            <mesh castShadow receiveShadow>
                <boxGeometry args={[1.2, 0.2, 0.45]} />
                <meshPhysicalMaterial 
                    map={textures.chassis} 
                    roughness={0.4} 
                    metalness={0.05} 
                    clearcoat={1.0}
                    clearcoatRoughness={0.05}
                    envMapIntensity={1.5}
                    reflectivity={1}
                />
            </mesh>

            {/* Embedded Effects Panel */}
            <group position={[0, 0.101, 0]} rotation={[-Math.PI / 2, 0, Math.PI]} scale={0.82}>
                {/* Panel Plate - Anodized brushed metal feel */}
                <mesh receiveShadow>
                    <boxGeometry args={[1.1, 0.38, 0.01]} />
                    <meshStandardMaterial 
                        color="#080808" 
                        metalness={0.95} 
                        roughness={0.15} 
                        envMapIntensity={0.8}
                    />
                </mesh>

                {/* Glow Knob (Filter) */}
                <group position={[-0.38, 0.08, 0.02]}>
                    <Text position={[0, 0.08, 0]} fontSize={0.03} color="#a855f7" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">GLOW</Text>
                    <mesh 
                        rotation={[0, 0, normFilter * Math.PI * 1.5]}
                        onClick={(e) => { e.stopPropagation(); handleStep(normFilter, onFilterChange); }}
                    >
                        <cylinderGeometry args={[0.045, 0.05, 0.04]} />
                        <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
                        <mesh position={[0, 0.03, 0.015]}>
                            <sphereGeometry args={[0.007]} />
                            <meshBasicMaterial color="#a855f7" />
                        </mesh>
                    </mesh>
                </group>

                {/* Echo Knob (Delay) */}
                <group position={[-0.18, 0.08, 0.02]}>
                    <Text position={[0, 0.08, 0]} fontSize={0.03} color="#a855f7" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">ECHO</Text>
                    <mesh 
                        rotation={[0, 0, normDelay * Math.PI * 1.5]}
                        onClick={(e) => { e.stopPropagation(); handleStep(normDelay, onDelayChange); }}
                    >
                        <cylinderGeometry args={[0.045, 0.05, 0.04]} />
                        <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.3} />
                        <mesh position={[0, 0.03, 0.015]}>
                            <sphereGeometry args={[0.007]} />
                            <meshBasicMaterial color="#a855f7" />
                        </mesh>
                    </mesh>
                </group>

                {/* Mix Slider */}
                <group position={[0.12, 0.08, 0.02]}>
                    <Text position={[0, 0.08, 0]} fontSize={0.03} color="#a855f7" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">MIX</Text>
                    <mesh position={[0, 0, -0.005]}>
                        <planeGeometry args={[0.18, 0.01]} />
                        <meshBasicMaterial color="#111" />
                    </mesh>
                    <mesh 
                        position={[-0.09 + (normDelay * 0.18), 0, 0.01]}
                        onClick={(e) => { e.stopPropagation(); handleStep(normDelay, onDelayChange); }}
                    >
                        <boxGeometry args={[0.02, 0.06, 0.02]} />
                        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={1.0} roughness={0.1} />
                    </mesh>
                </group>

                {/* Volume Slider */}
                <group position={[0.35, 0.08, 0.02]}>
                    <Text position={[0, 0.08, 0]} fontSize={0.03} color="#ec4899" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">VOL</Text>
                    <mesh position={[0, 0, -0.005]}>
                        <planeGeometry args={[0.18, 0.01]} />
                        <meshBasicMaterial color="#111" />
                    </mesh>
                    <mesh 
                        position={[-0.09 + (normVolume * 0.18), 0, 0.01]}
                        onClick={(e) => { e.stopPropagation(); handleStep(normVolume, onVolumeChange); }}
                    >
                        <boxGeometry args={[0.02, 0.06, 0.02]} />
                        <meshStandardMaterial color="#ec4899" emissive="#ec4899" emissiveIntensity={1.0} roughness={0.1} />
                    </mesh>
                </group>

                {/* Waveform Selection Buttons */}
                <group position={[0, -0.1, 0.01]}>
                    {[Waveform.SINE, Waveform.SQUARE, Waveform.SLEWED].map((w, i) => (
                        <mesh 
                            key={w} 
                            position={[i * 0.32 - 0.32, 0, 0]}
                            onClick={(e) => { e.stopPropagation(); setWaveform(w); }}
                        >
                            <boxGeometry args={[0.28, 0.08, 0.02]} />
                            <meshStandardMaterial 
                                color={waveform === w ? "#9333ea" : "#050505"} 
                                roughness={0.1}
                                metalness={0.7}
                                emissive={waveform === w ? "#6622dd" : "#000"}
                                emissiveIntensity={0.6}
                            />
                            <Text position={[0, 0, 0.015]} fontSize={0.03} color="white" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">
                                {w.toUpperCase()}
                            </Text>
                        </mesh>
                    ))}
                </group>
            </group>

            {/* Power Toggle Switch */}
            <mesh 
                position={[0.5, 0.02, 0.2]} 
                onClick={(e) => { e.stopPropagation(); toggleMute(); }}
            >
                <boxGeometry args={[0.12, 0.08, 0.04]} />
                <meshStandardMaterial 
                    color={isMuted ? "#441111" : "#114411"} 
                    emissive={isMuted ? "#ff0000" : "#00ff00"} 
                    emissiveIntensity={1.5}
                    roughness={0.2}
                />
                <Text position={[0, 0, 0.025]} fontSize={0.03} color="white" font="https://fonts.gstatic.com/s/orbitron/v25/yY9m0U9Y61SOfmRSrOn33FmY.woff">
                    {isMuted ? "OFF" : "ON"}
                </Text>
            </mesh>

            {/* Antennas - High-polished hyper-reflective chrome */}
            <mesh name="pitchAntenna" position={[0.55, 0.4, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.8]} />
                <meshPhysicalMaterial 
                    map={textures.metallic} 
                    metalness={1.0} 
                    roughness={0.0} 
                    color="#ffffff" 
                    envMapIntensity={2.5}
                    reflectivity={1.0}
                    clearcoat={1.0}
                />
            </mesh>

            <group position={[-0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <mesh name="volumeAntenna">
                    <torusGeometry args={[0.12, 0.014, 16, 64, Math.PI]} />
                    <meshPhysicalMaterial 
                        map={textures.metallic} 
                        metalness={1.0} 
                        roughness={0.0} 
                        color="#ffffff" 
                        envMapIntensity={2.5}
                        reflectivity={1.0}
                        clearcoat={1.0}
                    />
                </mesh>
            </group>
        </group>
    );
};
