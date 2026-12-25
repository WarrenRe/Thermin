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

// 1. Warm Honey-Cherry Woodgrain (Chassis) — rich amber tones, zero black
function createWarmCherryWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#9c5d2c');
  grad.addColorStop(0.35, '#bf7b42');
  grad.addColorStop(0.7, '#a86532');
  grad.addColorStop(1, '#8c5124');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * 512;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(116, 62, 24, 0.36)' : 'rgba(235, 179, 118, 0.28)';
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

// 2. Bright Brushed Champagne-Silver Aluminum (Top Control Deck) — high contrast against wood & colored controls
function createChampagneAluminumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#dde2ea');
  grad.addColorStop(0.5, '#eef1f6');
  grad.addColorStop(1, '#d2d9e4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const lum = 212 + Math.floor(Math.sin(y * 1.1) * 14 + (y % 5) * 3);
    ctx.fillStyle = `rgb(${lum}, ${lum + 2}, ${lum + 6})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 3. Textured Vertical Knurled / Fluted Knob Texture (distinct per knob!)
function createKnobGripTexture(baseHex: string, ridgeHex: string, ridgeCount: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);

  const step = 256 / ridgeCount;
  for (let i = 0; i < ridgeCount; i++) {
    const x = i * step;
    ctx.fillStyle = ridgeHex;
    ctx.fillRect(x, 0, step * 0.42, 128);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, 0, Math.max(1, step * 0.14), 128);
  }

  // Subtle horizontal bevel rings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(0, 4, 256, 4);
  ctx.fillRect(0, 120, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 4. Micro-Stipple Tactile Synth Keycap Texture (tinted cleanly with each button's unique color)
function createKeycapStippleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle tactile matte grain + bright beveled frame
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const n = ((x * 37 + y * 17) % 19) - 9;
      const v = 224 + n;
      ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 5. Brushed Titanium Stand Texture (Stand Column)
function createBrushedTitaniumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8d9cb0';
  ctx.fillRect(0, 0, 128, 256);

  for (let x = 0; x < 128; x += 2) {
    const lum = 135 + Math.floor(Math.sin(x * 0.9) * 18);
    ctx.fillStyle = `rgb(${lum}, ${lum + 6}, ${lum + 14})`;
    ctx.fillRect(x, 0, 1, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Distinct vintage-synth colorway per waveform button (zero duplicate colors)
const WAVEFORM_PALETTE: Record<Waveform, { base: string; active: string; glow: string }> = {
  [Waveform.CLASSIC]: { base: '#d97706', active: '#f59e0b', glow: '#fbbf24' }, // Warm Amber Gold
  [Waveform.ETHER]: { base: '#0d9488', active: '#14b8a6', glow: '#2dd4bf' },   // Luminous Teal Aqua
  [Waveform.ANALOG]: { base: '#c2410c', active: '#ea580c', glow: '#fb923c' },  // Terracotta Burnt Orange
  [Waveform.PULSE]: { base: '#be185d', active: '#ec4899', glow: '#f472b6' },   // Vibrant Rose Magenta
};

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
  const textures = useMemo(() => ({
    woodTex: createWarmCherryWoodTexture(),
    deckTex: createChampagneAluminumTexture(),
    glowKnobTex: createKnobGripTexture('#1d6fa5', '#38bdf8', 24),
    echoKnobTex: createKnobGripTexture('#7c3aed', '#c084fc', 16),
    keycapTex: createKeycapStippleTexture(),
    titaniumTex: createBrushedTitaniumTexture(),
  }), []);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((tex) => tex.dispose());
    };
  }, [textures]);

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
      powerLedRef.current.emissiveIntensity = isMuted ? 0.55 : 0.95 + (calmMotion ? 0 : Math.sin(t * 5) * 0.22);
    }
  });

  return (
    <group>
      {/* Main Lacquered Warm Honey-Cherry Wood Chassis — Ergonomically Sized (0.64m x 0.11m x 0.24m) */}
      <mesh castShadow receiveShadow position={[0, 0, 0]}>
        <boxGeometry args={[0.64, 0.11, 0.24]} />
        <meshPhysicalMaterial
          map={textures.woodTex}
          roughness={0.36}
          metalness={0.05}
          clearcoat={0.75}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* Warm Brushed Copper / Active Cyan Front Trim Strip */}
      <mesh position={[0, -0.045, 0.121]}>
        <boxGeometry args={[0.62, 0.009, 0.004]} />
        <meshBasicMaterial color={isMuted ? '#d98a5f' : '#22d3ee'} />
      </mesh>

      {/* Center Stand Pedestal — Brushed Titanium Shaft + Satin Slate-Teal Base (Zero Black) */}
      {!opticalAr && showStand && (
        <group position={[0, -0.46, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.022, 0.028, 0.82, 24]} />
            <meshStandardMaterial map={textures.titaniumTex} metalness={0.38} roughness={0.32} />
          </mesh>
          <mesh position={[0, -0.41, 0]} receiveShadow>
            <cylinderGeometry args={[0.18, 0.2, 0.032, 32]} />
            <meshStandardMaterial color="#476a7c" metalness={0.3} roughness={0.42} />
          </mesh>
        </group>
      )}

      {/* Ergonomic 3D Positioning Orbiter Bar — Frosted Pearl-Silver Plate + 5 Unique Color-Coded Buttons */}
      <group position={[0, -0.095, 0.145]} rotation={[-0.45, 0, 0]}>
        {!opticalAr && (
          <mesh position={[0, 0, -0.008]}>
            <boxGeometry args={[0.58, 0.064, 0.008]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.18} roughness={0.35} transparent opacity={0.85} />
          </mesh>
        )}

        {[
          { label: '▼ DOWN', x: -0.225, color: '#0284c7', accent: '#38bdf8', onClick: () => onAdjustHeight(-0.08) },
          { label: '▲ UP', x: -0.115, color: '#2563eb', accent: '#60a5fa', onClick: () => onAdjustHeight(0.08) },
          { label: '◎ CENTER', x: 0.0, color: '#0891b2', accent: '#22d3ee', onClick: onRecenter, primary: true },
          { label: 'NEAR', x: 0.115, color: '#6d28d9', accent: '#a78bfa', onClick: () => onAdjustDistance(-0.08) },
          { label: 'FAR', x: 0.225, color: '#a21caf', accent: '#e879f9', onClick: () => onAdjustDistance(0.08) },
        ].map((btn) => (
          <group key={btn.label} position={[btn.x, 0, 0.004]}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                btn.onClick();
              }}
            >
              <boxGeometry args={[btn.primary ? 0.112 : 0.098, 0.048, 0.015]} />
              <meshStandardMaterial
                map={textures.keycapTex}
                color={btn.color}
                emissive={btn.accent}
                emissiveIntensity={btn.primary ? 0.45 : 0.18}
                metalness={0.15}
                roughness={0.34}
              />
            </mesh>
            <Text
              position={[0, 0, 0.011]}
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
          position={[0, -0.046, 0.006]}
          fontSize={0.012}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
        >
          VR: B/Y CENTER · L-STICK HEIGHT · R-STICK DISTANCE
        </Text>
      </group>

      {/* Angled Brushed Champagne-Silver Top Control Deck (High Contrast — Zero Black!) */}
      <group position={[0, 0.06, 0.01]} rotation={[-1.18, 0, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[0.58, 0.2, 0.012]} />
          <meshStandardMaterial map={textures.deckTex} metalness={0.28} roughness={0.32} />
        </mesh>

        {/* Power Switch (Left-Top) — Brass Bezel + Vivid Emerald ON / Coral Crimson OFF */}
        <group position={[-0.22, 0.045, 0.012]}>
          <mesh position={[0, 0, -0.002]}>
            <boxGeometry args={[0.096, 0.056, 0.01]} />
            <meshStandardMaterial color="#d4a359" metalness={0.45} roughness={0.28} />
          </mesh>
          <mesh
            onClick={(e) => {
              e.stopPropagation();
              toggleMute();
            }}
          >
            <boxGeometry args={[0.084, 0.045, 0.016]} />
            <meshStandardMaterial
              ref={powerLedRef}
              map={textures.keycapTex}
              color={isMuted ? '#e11d48' : '#10b981'}
              emissive={isMuted ? '#fb7185' : '#34d399'}
              emissiveIntensity={0.85}
              metalness={0.12}
              roughness={0.28}
            />
          </mesh>
          <Text position={[0, 0, 0.011]} fontSize={0.018} color="#ffffff" anchorX="center" anchorY="middle">
            {isMuted ? 'OFF' : 'ON'}
          </Text>
        </group>

        {/* GLOW Filter Knob — Knurled Cobalt-Sapphire Grip + Brass Base Collar + Pearl Cap */}
        <group position={[-0.07, 0.045, 0.012]}>
          <Text position={[0, 0.041, 0.001]} fontSize={0.015} color="#1e293b" anchorX="center" anchorY="middle">
            GLOW
          </Text>
          {/* Distinct Brass Collar Ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.002]}>
            <cylinderGeometry args={[0.031, 0.033, 0.006, 24]} />
            <meshStandardMaterial color="#d4a359" metalness={0.45} roughness={0.26} />
          </mesh>
          <mesh
            rotation={[Math.PI / 2, filterNorm * Math.PI * 1.5 - 2.3, 0]}
            onClick={(e) => {
              e.stopPropagation();
              stepNormalized(filterNorm, onFilterChange);
            }}
          >
            <cylinderGeometry args={[0.024, 0.027, 0.024, 24]} />
            <meshStandardMaterial map={textures.glowKnobTex} metalness={0.25} roughness={0.32} />
            {/* Distinct Pearl-Silver Top Cap */}
            <mesh position={[0, 0.0125, 0]}>
              <cylinderGeometry args={[0.02, 0.021, 0.003, 24]} />
              <meshStandardMaterial color="#f1f5f9" metalness={0.3} roughness={0.22} />
            </mesh>
            {/* Cyan Indicator Marker */}
            <mesh position={[0, 0.015, 0.014]}>
              <sphereGeometry args={[0.0048, 12, 12]} />
              <meshBasicMaterial color="#0284c7" />
            </mesh>
          </mesh>
        </group>

        {/* ECHO Delay Knob — Fluted Amethyst-Purple Grip + Copper Base Collar + Warm Cream Cap */}
        <group position={[0.07, 0.045, 0.012]}>
          <Text position={[0, 0.041, 0.001]} fontSize={0.015} color="#1e293b" anchorX="center" anchorY="middle">
            ECHO
          </Text>
          {/* Distinct Rose-Copper Collar Ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.002]}>
            <cylinderGeometry args={[0.031, 0.033, 0.006, 24]} />
            <meshStandardMaterial color="#c97a5b" metalness={0.45} roughness={0.26} />
          </mesh>
          <mesh
            rotation={[Math.PI / 2, delayMix * Math.PI * 1.5 - 2.3, 0]}
            onClick={(e) => {
              e.stopPropagation();
              stepNormalized(delayMix, onDelayChange);
            }}
          >
            <cylinderGeometry args={[0.024, 0.027, 0.024, 24]} />
            <meshStandardMaterial map={textures.echoKnobTex} metalness={0.25} roughness={0.32} />
            {/* Distinct Warm Cream Top Cap */}
            <mesh position={[0, 0.0125, 0]}>
              <cylinderGeometry args={[0.02, 0.021, 0.003, 24]} />
              <meshStandardMaterial color="#fef3c7" metalness={0.25} roughness={0.25} />
            </mesh>
            {/* Amethyst Indicator Marker */}
            <mesh position={[0, 0.015, 0.014]}>
              <sphereGeometry args={[0.0048, 12, 12]} />
              <meshBasicMaterial color="#7c3aed" />
            </mesh>
          </mesh>
        </group>

        {/* Brand Etching on Bright Champagne Deck */}
        <Text position={[0.2, 0.045, 0.01]} fontSize={0.0145} color="#334155" anchorX="center" anchorY="middle">
          ETHER-HANDS
        </Text>

        {/* Waveform Selector Buttons — 4 Distinct Vintage-Synth Keycap Colors + Stippled Texture */}
        <group position={[0, -0.046, 0.012]}>
          {WAVEFORM_OPTIONS.map((opt, idx) => {
            const selected = waveform === opt.id;
            const palette = WAVEFORM_PALETTE[opt.id];
            const x = -0.195 + idx * 0.13;
            return (
              <group key={opt.id} position={[x, 0, 0]}>
                {/* Subtle raised cream/gold selection collar when active */}
                {selected && (
                  <mesh position={[0, 0, -0.002]}>
                    <boxGeometry args={[0.123, 0.052, 0.009]} />
                    <meshBasicMaterial color="#fef3c7" />
                  </mesh>
                )}
                <mesh
                  onClick={(e) => {
                    e.stopPropagation();
                    setWaveform(opt.id);
                  }}
                >
                  <boxGeometry args={[0.115, 0.044, 0.015]} />
                  <meshStandardMaterial
                    map={textures.keycapTex}
                    color={selected ? palette.active : palette.base}
                    emissive={palette.glow}
                    emissiveIntensity={selected ? 0.55 : 0.08}
                    metalness={0.14}
                    roughness={0.34}
                  />
                </mesh>
                <Text
                  position={[0, 0, 0.011]}
                  fontSize={0.014}
                  color="#ffffff"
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
          RIGHT SIDE (+X): VERTICAL CHROME PITCH ANTENNA + BRASS COLLAR
         ==================================================================== */}
      <group position={[0.34, 0.04, 0]}>
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.022, 0.026, 0.03, 20]} />
          <meshStandardMaterial color="#d4a359" metalness={0.6} roughness={0.22} />
        </mesh>

        <mesh ref={pitchAntennaRef as React.RefObject<THREE.Mesh>} name="pitchAntenna" position={[0, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.007, 0.0085, 0.5, 24]} />
          <meshPhysicalMaterial color="#f8fafc" metalness={0.75} roughness={0.1} clearcoat={1} />
        </mesh>

        <mesh position={[0, 0.51, 0]}>
          <sphereGeometry args={[0.011, 16, 16]} />
          <meshPhysicalMaterial color="#ffffff" metalness={0.7} roughness={0.08} />
        </mesh>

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
          LEFT SIDE (-X): HORIZONTAL CHROME VOLUME LOOP + ROSE-COPPER COLLAR
         ==================================================================== */}
      <group position={[-0.41, 0.01, 0]}>
        <mesh position={[0.07, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.009, 0.011, 0.06, 16]} />
          <meshStandardMaterial color="#c97a5b" metalness={0.6} roughness={0.22} />
        </mesh>

        <mesh
          ref={volumeAntennaRef as React.RefObject<THREE.Mesh>}
          name="volumeAntenna"
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <torusGeometry args={[0.095, 0.008, 16, 48]} />
          <meshPhysicalMaterial color="#f8fafc" metalness={0.75} roughness={0.1} clearcoat={1} />
        </mesh>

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
