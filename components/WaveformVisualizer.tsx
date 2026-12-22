import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';

interface WaveformVisualizerProps {
  analyser: AnalyserNode | null;
  noteColorRef: React.MutableRefObject<string>;
  noteText: string;
  freqText: string;
  volumeNormRef: React.MutableRefObject<number>;
  isMuted: boolean;
  opticalAr: boolean;
}

const VISUALIZER_POINTS = 128;

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  analyser,
  noteColorRef,
  noteText,
  freqText,
  volumeNormRef,
  isMuted,
  opticalAr,
}) => {
  const timeDataArray = useMemo(
    () => (analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(VISUALIZER_POINTS)),
    [analyser]
  );
  const freqDataArray = useMemo(
    () => (analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(VISUALIZER_POINTS)),
    [analyser]
  );

  const { waveformLine, spectrumLine } = useMemo(() => {
    const createLine = (width: number) => {
      const geometry = new THREE.BufferGeometry();
      const points = new Float32Array(VISUALIZER_POINTS * 3);
      for (let i = 0; i < VISUALIZER_POINTS; i++) {
        points[i * 3] = (i / (VISUALIZER_POINTS - 1)) * width - width / 2;
        points[i * 3 + 1] = 0;
        points[i * 3 + 2] = 0;
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
      const material = new THREE.LineBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.9,
      });
      return new THREE.Line(geometry, material);
    };

    return {
      waveformLine: createLine(0.82),
      spectrumLine: createLine(0.82),
    };
  }, []);

  useEffect(() => {
    return () => {
      waveformLine.geometry.dispose();
      (waveformLine.material as THREE.Material).dispose();
      spectrumLine.geometry.dispose();
      (spectrumLine.material as THREE.Material).dispose();
    };
  }, [waveformLine, spectrumLine]);

  const panelBorderRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    const color = noteColorRef.current || '#22d3ee';
    const vol = isMuted ? 0 : volumeNormRef.current;

    if (panelBorderRef.current) {
      panelBorderRef.current.color.lerp(new THREE.Color(color), 0.15);
    }

    const wfPositions = waveformLine.geometry.attributes.position as THREE.BufferAttribute;
    const spPositions = spectrumLine.geometry.attributes.position as THREE.BufferAttribute;

    if (analyser && !isMuted) {
      analyser.getByteTimeDomainData(timeDataArray);
      analyser.getByteFrequencyData(freqDataArray);

      for (let i = 0; i < VISUALIZER_POINTS; i++) {
        const sample = (timeDataArray[i % timeDataArray.length] / 128.0) - 1.0;
        wfPositions.setY(i, sample * 0.13);

        const mag = freqDataArray[i % freqDataArray.length] / 255.0;
        spPositions.setY(i, mag * 0.14 - 0.08);
      }
    } else {
      // Gentle idle horizon shimmer
      const t = state.clock.getElapsedTime();
      for (let i = 0; i < VISUALIZER_POINTS; i++) {
        const x = i / VISUALIZER_POINTS;
        wfPositions.setY(i, Math.sin(x * Math.PI * 4 + t * 1.4) * 0.008);
        spPositions.setY(i, -0.075);
      }
    }

    wfPositions.needsUpdate = true;
    spPositions.needsUpdate = true;
    (waveformLine.material as THREE.LineBasicMaterial).color.set(color);
    (waveformLine.material as THREE.LineBasicMaterial).opacity = isMuted ? 0.3 : 0.65 + vol * 0.35;
    (spectrumLine.material as THREE.LineBasicMaterial).color.set('#a855f7');
    (spectrumLine.material as THREE.LineBasicMaterial).opacity = isMuted ? 0.18 : 0.45 + vol * 0.45;
  });

  return (
    <group position={[0, 0.56, -0.26]}>
      {/* Frosted Spatial Readout Backplate (Hidden/Transparent in Optical AR) */}
      {!opticalAr && (
        <mesh position={[0, 0, -0.012]}>
          <planeGeometry args={[0.94, 0.34]} />
          <meshBasicMaterial color="#070a14" transparent opacity={0.76} />
        </mesh>
      )}

      {/* Subtle Luminous Top Accent Line */}
      <mesh position={[0, 0.17, -0.008]}>
        <planeGeometry args={[0.94, 0.006]} />
        <meshBasicMaterial ref={panelBorderRef} color="#22d3ee" />
      </mesh>

      {/* Spatial Note & Frequency Readout (High-contrast, comfortable viewing angle) */}
      <Text
        position={[-0.41, 0.11, 0.002]}
        fontSize={0.055}
        color={isMuted ? '#64748b' : '#ffffff'}
        anchorX="left"
        anchorY="middle"
      >
        {isMuted ? 'STANDBY' : noteText}
      </Text>
      <Text
        position={[0.41, 0.11, 0.002]}
        fontSize={0.032}
        color="#22d3ee"
        anchorX="right"
        anchorY="middle"
      >
        {isMuted ? 'PRESS SPACE OR ON' : freqText}
      </Text>

      {/* Live Waveform & Spectrum Lines */}
      <group position={[0, -0.02, 0.004]}>
        <primitive object={waveformLine} />
        <primitive object={spectrumLine} />
      </group>
    </group>
  );
};
