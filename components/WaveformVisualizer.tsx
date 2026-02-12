
import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface WaveformVisualizerProps {
    analyser: AnalyserNode | null;
    color: string;
}

const VISUALIZER_POINTS = 128;

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({ analyser, color }) => {
    const waveformLineRef = useRef<THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>>(null!);
    const spectrumLineRef = useRef<THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>>(null!);
    
    const timeDataArray = useMemo(() => analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(0), [analyser]);
    const freqDataArray = useMemo(() => analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(0), [analyser]);

    // Create the two lines: one for Waveform, one for Spectrum
    const { waveformLine, spectrumLine } = useMemo(() => {
        const createLine = () => {
            const geometry = new THREE.BufferGeometry();
            const points = new Float32Array(VISUALIZER_POINTS * 3);
            for (let i = 0; i < VISUALIZER_POINTS; i++) {
                points[i * 3] = (i / (VISUALIZER_POINTS - 1)) * 1.0 - 0.5; // width of 1.0, centered
            }
            geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
            const material = new THREE.LineBasicMaterial({ linewidth: 2, transparent: true, opacity: 0.8 });
            return new THREE.Line(geometry, material);
        };

        return {
            waveformLine: createLine(),
            spectrumLine: createLine()
        };
    }, []);

    useFrame(() => {
        if (analyser) {
            // Update Waveform (Time Domain)
            if (waveformLineRef.current) {
                const line = waveformLineRef.current;
                analyser.getByteTimeDomainData(timeDataArray);
                const positions = line.geometry.attributes.position as THREE.BufferAttribute;

                for (let i = 0; i < VISUALIZER_POINTS; i++) {
                    const v = timeDataArray[i] / 128.0; // value from 0 to 2
                    positions.setY(i, (v - 1) * 0.25); // y range
                }
                positions.needsUpdate = true;
                line.material.color.set(color);
            }

            // Update Spectrum (Frequency Domain)
            if (spectrumLineRef.current) {
                const line = spectrumLineRef.current;
                analyser.getByteFrequencyData(freqDataArray);
                const positions = line.geometry.attributes.position as THREE.BufferAttribute;

                for (let i = 0; i < VISUALIZER_POINTS; i++) {
                    // Use logarithmic-ish mapping or just direct magnitude
                    const v = freqDataArray[i] / 255.0; // value from 0 to 1
                    positions.setY(i, (v * 0.4) - 0.2); // y range, offset slightly
                }
                positions.needsUpdate = true;
                line.material.color.set(color);
            }
        }
    });

    if (!analyser) return null;

    return (
        <group position={[0, 1.6, -1]}>
            {/* Waveform on the left */}
            <group position={[-0.6, 0, 0]}>
                <primitive object={waveformLine} ref={waveformLineRef} />
            </group>
            
            {/* Spectrum on the right */}
            <group position={[0.6, 0, 0]}>
                <primitive object={spectrumLine} ref={spectrumLineRef} />
            </group>
        </group>
    );
};
