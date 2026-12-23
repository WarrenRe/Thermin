import React, { useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { Waveform } from '../types';
import { WAVEFORM_OPTIONS } from '../constants';

interface ThereminModelProps {
  pitchAntennaRef: React.RefObject<THREE.Object3D | null>;
  volumeAntennaRef: React.RefObject<THREE.Object3D | null>;
  isMuted: boolean;
  toggleMute: () => void;
  waveform: Waveform;
  setWaveform: (w: Waveform) => void;
  filterNorm: number;
  onFilterChange: (val: number) => void;
  delayMix: number;
  onDelayChange: (val: number) => void;
  pitchNormRef: React.MutableRefObject<number>;
  volumeNormRef: React.MutableRefObject<number>;
  noteColorRef: React.MutableRefObject<string>;
  calmMotion: boolean;
  opticalAr: boolean;
  showStand?: boolean;
  onRecenter: () => void;
  onAdjustHeight: (deltaMeters: number) => void;
  onAdjustDistance: (deltaMeters: number) => void;
}

function createWalnutTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#361f12');
  grad.addColorStop(0.5, '#4b2a17');
  grad.addColorStop(1, '#2f1a0f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * 512;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(20, 10, 4, 0.35)' : 'rgba(110, 66, 36, 0.22)';
    ctx.lineWidth = 1 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.015 + i * 0.27) * 5 + Math.cos(x * 0.03 - i) * 2;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#151822';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const lum = 18 + Math.floor(Math.sin(y * 1.3) * 8 + (y % 5) * 2);
    ctx.fillStyle = `rgb(${lum}, ${lum + 3}, ${lum + 8})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ThereminModel: React.FC<ThereminModelProps> = ({
  pitchAntennaRef,
  volumeAntennaRef,
  isMuted,
  toggleMute,
  waveform,
  setWaveform,
  filterNorm,
  onFilterChange,
  delayMix,
  onDelayChange,
  pitchNormRef,
  volumeNormRef,
  noteColorRef,
  calmMotion,
  opticalAr,
  showStand = true,
  onRecenter,
  onAdjustHeight,
  onAdjustDistance,
}) => {
  const { walnutTex, brushedTex } = useMemo(() => ({
    walnutTex: createWalnutTexture(),
    brushedTex: createBrushedMetalTexture(),
  }), []);

  useEffect(() => {
    return () => {
      walnutTex.dispose();
      brushedTex.dispose();
    };
  }, [walnutTex, brushedTex]);

  const pitchHalo1Ref = useRef<THREE.Mesh>(null);
  const pitchHalo2Ref = useRef<THREE.Mesh>(null);
  const volumeRingRef = useRef<THREE.Mesh>(null);
  const powerLedRef = useRef<THREE.MeshStandardMaterial>(null);

  const stepNormalized = (current: number, updater: (v: number) => void) => {
    const next = (Math.round(current * 5) + 1) % 6;
    updater(next / 5);
  };

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const p = pitchNormRef.current;
    const v = volumeNormRef.current;
    const active = !isMuted && v > 0.02;
    const targetColor = new THREE.Color(noteColorRef.current || '#22d3ee');

    if (pitchHalo1Ref.current) {
      const mat = pitchHalo1Ref.current.material as THREE.MeshBasicMaterial;
      const pulse = calmMotion ? 0 : Math.sin(t * 4) * 0.04;
      const s = 0.65 + (1 - p) * 0.55 + pulse;
      pitchHalo1Ref.current.scale.set(s, s, 1);
      pitchHalo1Ref.current.position.y = 0.12 + p * 0.36;
      mat.color.lerp(targetColor, 0.15);
      mat.opacity = active ? (opticalAr ? 0.72 : 0.48) : 0.16;
    }

    if (pitchHalo2Ref.current) {
      const mat = pitchHalo2Ref.current.material as THREE.MeshBasicMaterial;
      const pulse = calmMotion ? 0 : Math.cos(t * 3.1) * 0.05;
      const s = 0.9 + (1 - p) * 0.7 + pulse;
      pitchHalo2Ref.current.scale.set(s, s, 1);
      pitchHalo2Ref.current.position.y = 0.28 + Math.sin(t * 1.4) * (calmMotion ? 0.01 : 0.04);
      mat.color.lerp(targetColor, 0.12);
      mat.opacity = active ? (opticalAr ? 0.42 : 0.25) : 0.09;
    }

    if (volumeRingRef.current) {
      const mat = volumeRingRef.current.material as THREE.MeshBasicMaterial;
      const s = 0.8 + v * 0.55;
      volumeRingRef.current.scale.set(s, s, 1);
      volumeRingRef.current.position.y = 0.015 + v * 0.12;
      mat.opacity = active ? (0.18 + v * (opticalAr ? 0.65 : 0.45)) : 0.12;
    }

    if (powerLedRef.current) {
      powerLedRef.current.emissiveIntensity = isMuted ? 0.8 : 1.8 + (calmMotion ? 0 : Math.sin(t * 5) * 0.35);
    }
  });

  return (
    <group>
      {/* Main Lacquered Walnut Chassis — Ergonomically Sized (0.64m wide x 0.11m tall x 0.24m deep) */}
      <mesh castShadow receiveShadow position={[0, 0, 0]}>
        <boxGeometry args={[0.64, 0.11, 0.24]} />
        <meshPhysicalMaterial
          map={walnutTex}
          roughness={0.34}
          metalness={0.08}
          clearcoat={0.9}
          clearcoatRoughness={0.08}
        />
      </mesh>

      {/* Subtle Cyan Accent Trim Strip along Front Edge */}
      <mesh position={[0, -0.045, 0.121]}>
        <boxGeometry args={[0.62, 0.008, 0.004]} />
        <meshBasicMaterial color={isMuted ? '#475569' : '#22d3ee'} />
      </mesh>

      {/* Center Stand Pedestal (hidden in Optical AR or seated low/local-space heights so it never clips) */}
      {!opticalAr && showStand && (
        <group position={[0, -0.46, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.028, 0.82, 24]} />
            <meshStandardMaterial color="#181b24" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.41, 0]} receiveShadow>
            <cylinderGeometry args={[0.18, 0.2, 0.03, 32]} />
            <meshStandardMaterial color="#12141c" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )}

      {/* Ergonomic 3D Positioning Orbiter Bar (Hand-Tracking, VR Ray & Desktop Clickable) */}
      <group position={[0, -0.095, 0.145]} rotation={[-0.45, 0, 0]}>
        {!opticalAr && (
          <mesh position={[0, 0, -0.008]}>
            <boxGeometry args={[0.58, 0.062, 0.008]} />
            <meshStandardMaterial color="#0b101d" metalness={0.5} roughness={0.4} transparent opacity={0.88} />
          </mesh>
        )}

        {[
          { label: '▼ DOWN', x: -0.225, color: '#0f172a', accent: '#38bdf8', onClick: () => onAdjustHeight(-0.08) },
          { label: '▲ UP', x: -0.115, color: '#0f172a', accent: '#38bdf8', onClick: () => onAdjustHeight(0.08) },
          { label: '◎ CENTER', x: 0.0, color: '#155e75', accent: '#22d3ee', onClick: onRecenter, primary: true },
          { label: 'NEAR', x: 0.115, color: '#0f172a', accent: '#a855f7', onClick: () => onAdjustDistance(-0.08) },
          { label: 'FAR', x: 0.225, color: '#0f172a', accent: '#a855f7', onClick: () => onAdjustDistance(0.08) },
        ].map((btn) => (
          <group key={btn.label} position={[btn.x, 0, 0.004]}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                btn.onClick();
              }}
            >
              <boxGeometry args={[btn.primary ? 0.112 : 0.098, 0.048, 0.014]} />
              <meshStandardMaterial
                color={btn.color}
                emissive={btn.accent}
                emissiveIntensity={btn.primary ? 0.65 : 0.22}
                metalness={0.5}
                roughness={0.28}
              />
            </mesh>
            <Text
              position={[0, 0, 0.01]}
              fontSize={0.0145}
              color="#ffffff"
              anchorX="center"
              anchorY="middle"
            >
              {btn.label}
            </Text>
          </group>
        ))}

        <Text
          position={[0, -0.044, 0.006]}
          fontSize={0.012}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
        >
          VR: B/Y CENTER · L-STICK HEIGHT · R-STICK DISTANCE
        </Text>
      </group>

      {/* Angled Brushed-Aluminum Top Control Deck (Tilted toward Player for Easy XR & Desktop Reading) */}
      <group position={[0, 0.06, 0.01]} rotation={[-1.18, 0, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[0.58, 0.2, 0.012]} />
          <meshStandardMaterial map={brushedTex} metalness={0.82} roughness={0.25} />
        </mesh>

        {/* Power Switch (Left-Top) */}
        <group position={[-0.22, 0.045, 0.012]}>
          <mesh
            onClick={(e) => {
              e.stopPropagation();
              toggleMute();
            }}
          >
            <boxGeometry args={[0.085, 0.046, 0.016]} />
            <meshStandardMaterial
              ref={powerLedRef}
              color={isMuted ? '#3b1018' : '#083a2d'}
              emissive={isMuted ? '#f43f5e' : '#10b981'}
              emissiveIntensity={1.5}
              roughness={0.25}
            />
          </mesh>
          <Text position={[0, 0, 0.011]} fontSize={0.018} color="#ffffff" anchorX="center" anchorY="middle">
            {isMuted ? 'OFF' : 'ON'}
          </Text>
        </group>

        {/* Glow Filter Knob */}
        <group position={[-0.07, 0.045, 0.012]}>
          <Text position={[0, 0.038, 0]} fontSize={0.015} color="#cbd5e1" anchorX="center" anchorY="middle">
            GLOW
          </Text>
          <mesh
            rotation={[Math.PI / 2, filterNorm * Math.PI * 1.5 - 2.3, 0]}
            onClick={(e) => {
              e.stopPropagation();
              stepNormalized(filterNorm, onFilterChange);
            }}
          >
            <cylinderGeometry args={[0.024, 0.027, 0.022, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.2} />
            <mesh position={[0, 0.012, 0.015]}>
              <sphereGeometry args={[0.0045, 12, 12]} />
              <meshBasicMaterial color="#22d3ee" />
            </mesh>
          </mesh>
        </group>

        {/* Echo Delay Knob */}
        <group position={[0.07, 0.045, 0.012]}>
          <Text position={[0, 0.038, 0]} fontSize={0.015} color="#cbd5e1" anchorX="center" anchorY="middle">
            ECHO
          </Text>
          <mesh
            rotation={[Math.PI / 2, delayMix * Math.PI * 1.5 - 2.3, 0]}
            onClick={(e) => {
              e.stopPropagation();
              stepNormalized(delayMix, onDelayChange);
            }}
          >
            <cylinderGeometry args={[0.024, 0.027, 0.022, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.2} />
            <mesh position={[0, 0.012, 0.015]}>
              <sphereGeometry args={[0.0045, 12, 12]} />
              <meshBasicMaterial color="#c084fc" />
            </mesh>
          </mesh>
        </group>

        {/* Brand Etching */}
        <Text position={[0.2, 0.045, 0.01]} fontSize={0.014} color="#94a3b8" anchorX="center" anchorY="middle">
          ETHER-HANDS
        </Text>

        {/* Waveform Selector Buttons (Large Ergonomic Hit Targets) */}
        <group position={[0, -0.046, 0.012]}>
          {WAVEFORM_OPTIONS.map((opt, idx) => {
            const selected = waveform === opt.id;
            const x = -0.195 + idx * 0.13;
            return (
              <group key={opt.id} position={[x, 0, 0]}>
                <mesh
                  onClick={(e) => {
                    e.stopPropagation();
                    setWaveform(opt.id);
                  }}
                >
                  <boxGeometry args={[0.115, 0.044, 0.014]} />
                  <meshStandardMaterial
                    color={selected ? '#155e75' : '#0f172a'}
                    emissive={selected ? '#22d3ee' : '#000000'}
                    emissiveIntensity={selected ? 0.7 : 0}
                    metalness={0.6}
                    roughness={0.25}
                  />
                </mesh>
                <Text
                  position={[0, 0, 0.01]}
                  fontSize={0.014}
                  color={selected ? '#ffffff' : '#94a3b8'}
                  anchorX="center"
                  anchorY="middle"
                >
                  {opt.label.toUpperCase()}
                </Text>
              </group>
            );
          })}
        </group>
      </group>

      {/* ====================================================================
          RIGHT SIDE (+X): VERTICAL CHROME PITCH ANTENNA + FIELD HALO
         ==================================================================== */}
      <group position={[0.34, 0.04, 0]}>
        {/* Brass Mounting Collar */}
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.022, 0.026, 0.03, 20]} />
          <meshStandardMaterial color="#d4a359" metalness={0.92} roughness={0.18} />
        </mesh>

        {/* Actual Pitch Antenna Reference (Measured at midpoint for true proximity!) */}
        <mesh ref={pitchAntennaRef as React.RefObject<THREE.Mesh>} name="pitchAntenna" position={[0, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.007, 0.0085, 0.5, 24]} />
          <meshPhysicalMaterial color="#f8fafc" metalness={1} roughness={0.06} clearcoat={1} />
        </mesh>

        {/* Tip Cap Sphere */}
        <mesh position={[0, 0.51, 0]}>
          <sphereGeometry args={[0.011, 16, 16]} />
          <meshPhysicalMaterial color="#ffffff" metalness={1} roughness={0.04} />
        </mesh>

        {/* Dynamic Capacitive Pitch Field Rings */}
        <mesh ref={pitchHalo1Ref} position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.08, 0.092, 48]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={pitchHalo2Ref} position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.13, 0.138, 48]} />
          <meshBasicMaterial color="#a855f7" transparent opacity={0.2} side={THREE.DoubleSide} />
        </mesh>

        <Text position={[0, -0.08, 0.05]} fontSize={0.022} color="#22d3ee" anchorX="center" anchorY="middle">
          PITCH
        </Text>
      </group>

      {/* ====================================================================
          LEFT SIDE (-X): HORIZONTAL CHROME VOLUME LOOP + FIELD RING
         ==================================================================== */}
      <group position={[-0.41, 0.01, 0]}>
        {/* Horizontal Connector Stem */}
        <mesh position={[0.07, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.009, 0.011, 0.06, 16]} />
          <meshStandardMaterial color="#d4a359" metalness={0.9} roughness={0.2} />
        </mesh>

        {/* Actual Volume Loop Reference (Horizontal XZ Loop — Lift Left Hand Above to Swell Volume) */}
        <mesh
          ref={volumeAntennaRef as React.RefObject<THREE.Mesh>}
          name="volumeAntenna"
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <torusGeometry args={[0.095, 0.008, 16, 48]} />
          <meshPhysicalMaterial color="#f8fafc" metalness={1} roughness={0.06} clearcoat={1} />
        </mesh>

        {/* Dynamic Capacitive Volume Field Ring */}
        <mesh ref={volumeRingRef} position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.095, 0.112, 48]} />
          <meshBasicMaterial color="#38f29c" transparent opacity={0.3} side={THREE.DoubleSide} />
        </mesh>

        <Text position={[0, -0.07, 0.06]} fontSize={0.022} color="#38f29c" anchorX="center" anchorY="middle">
          VOLUME
        </Text>
      </group>
    </group>
  );
};
