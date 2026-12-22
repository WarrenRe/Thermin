import React, { useRef, useMemo, useEffect, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { ThereminAudioEngine } from '../hooks/useThereminAudio';
import { ThereminModel } from './ThereminModel';
import { WaveformVisualizer } from './WaveformVisualizer';
import {
  PITCH_MAX_DIST_M,
  PITCH_MIN_DIST_M,
  VOLUME_MAX_DIST_M,
  VOLUME_MIN_DIST_M,
} from '../constants';
import { ThereminTelemetry } from '../types';

interface ThereminSceneProps {
  audio: ThereminAudioEngine;
  entered: boolean;
  opticalAr: boolean;
  calmMotion: boolean;
  desktopHoverMode: boolean;
  recenterNonce: number;
  onTelemetry: (t: ThereminTelemetry) => void;
}

function getInputSourceWorldPos(
  source: XRInputSource,
  frame: XRFrame,
  refSpace: XRReferenceSpace,
  out: THREE.Vector3
): { found: boolean; isHand: boolean } {
  // 1. Prefer WebXR Hand Tracking (Index Fingertip -> Middle Metacarpal -> Wrist)
  if (source.hand && typeof frame.getJointPose === 'function') {
    const jointNames: XRHandJoint[] = ['index-finger-tip', 'middle-finger-metacarpal', 'wrist'];
    for (const jointName of jointNames) {
      const jointSpace = source.hand.get(jointName);
      if (jointSpace) {
        const jointPose = frame.getJointPose(jointSpace, refSpace);
        if (jointPose) {
          const p = jointPose.transform.position;
          out.set(p.x, p.y, p.z);
          return { found: true, isHand: true };
        }
      }
    }
  }

  // 2. Fallback to WebXR Controller Space (gripSpace -> targetRaySpace)
  const space = source.gripSpace || source.targetRaySpace;
  if (space) {
    const pose = frame.getPose(space, refSpace);
    if (pose) {
      const p = pose.transform.position;
      out.set(p.x, p.y, p.z);
      return { found: true, isHand: false };
    }
  }

  return { found: false, isHand: false };
}

export const ThereminScene: React.FC<ThereminSceneProps> = ({
  audio,
  entered,
  opticalAr,
  calmMotion,
  desktopHoverMode,
  recenterNonce,
  onTelemetry,
}) => {
  const { gl } = useThree();
  const instrumentGroupRef = useRef<THREE.Group>(null);
  const pitchAntennaRef = useRef<THREE.Object3D>(null);
  const volumeAntennaRef = useRef<THREE.Object3D>(null);
  const accentLightRef = useRef<THREE.SpotLight>(null);

  const rightOrbRef = useRef<THREE.Mesh>(null);
  const leftOrbRef = useRef<THREE.Mesh>(null);

  // Dynamic glowing capacitive energy arcs from hands/controllers to antennas
  const { pitchBeam, volumeBeam } = useMemo(() => {
    const mkBeam = (color: string) => {
      const geom = new THREE.BufferGeometry();
      const arr = new Float32Array(24 * 3);
      geom.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
      return new THREE.Line(geom, mat);
    };
    return {
      pitchBeam: mkBeam('#22d3ee'),
      volumeBeam: mkBeam('#38f29c'),
    };
  }, []);

  useEffect(() => {
    return () => {
      pitchBeam.geometry.dispose();
      (pitchBeam.material as THREE.Material).dispose();
      volumeBeam.geometry.dispose();
      (volumeBeam.material as THREE.Material).dispose();
    };
  }, [pitchBeam, volumeBeam]);

  // Fast 60fps mutable refs (zero React re-renders during play)
  const pitchNormRef = useRef(0.35);
  const volumeNormRef = useRef(0);
  const noteColorRef = useRef('#22d3ee');
  const lastTelemetryPushRef = useRef(0);
  const [displayNote, setDisplayNote] = useState('--');
  const [displayFreq, setDisplayFreq] = useState('--- Hz');

  // Desktop / Touch pointer tracking state
  const pointerDownRef = useRef(false);
  const pointerNormRef = useRef({ x: 0.5, y: 0.5, isTouch: false });

  useEffect(() => {
    const dom = gl.domElement;
    const onDown = (e: PointerEvent) => {
      pointerDownRef.current = true;
      pointerNormRef.current = {
        x: Math.max(0, Math.min(1, e.clientX / window.innerWidth)),
        y: Math.max(0, Math.min(1, 1 - e.clientY / window.innerHeight)),
        isTouch: e.pointerType === 'touch',
      };
    };
    const onMove = (e: PointerEvent) => {
      pointerNormRef.current = {
        x: Math.max(0, Math.min(1, e.clientX / window.innerWidth)),
        y: Math.max(0, Math.min(1, 1 - e.clientY / window.innerHeight)),
        isTouch: e.pointerType === 'touch',
      };
    };
    const onUp = () => {
      pointerDownRef.current = false;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  // Recenter instrument ergonomically in front of player in XR (1.02m height, 0.58m forward)
  const cameraRef = useThree((s) => s.camera);
  useEffect(() => {
    if (!instrumentGroupRef.current || recenterNonce === 0) return;
    if (gl.xr.isPresenting) {
      const xrCam = gl.xr.getCamera();
      const camPos = new THREE.Vector3();
      const camDir = new THREE.Vector3(0, 0, -1);
      xrCam.getWorldPosition(camPos);
      camDir.applyQuaternion(xrCam.quaternion);
      camDir.y = 0;
      if (camDir.lengthSq() < 0.001) camDir.set(0, 0, -1);
      camDir.normalize();

      const targetPos = camPos.clone().addScaledVector(camDir, 0.58);
      targetPos.y = Math.max(0.75, camPos.y - 0.42);
      instrumentGroupRef.current.position.copy(targetPos);
      instrumentGroupRef.current.lookAt(camPos.x, targetPos.y, camPos.z);
    } else {
      instrumentGroupRef.current.position.set(0, 0.98, -0.58);
      instrumentGroupRef.current.rotation.set(0, 0, 0);
      cameraRef.position.set(0, 1.38, 0.48);
      cameraRef.lookAt(0, 1.06, -0.58);
    }
  }, [recenterNonce, gl, cameraRef]);

  // Reusable scratch vectors (zero GC allocations per frame)
  const pitchWorldVec = useMemo(() => new THREE.Vector3(), []);
  const volumeWorldVec = useMemo(() => new THREE.Vector3(), []);
  const rightPosVec = useMemo(() => new THREE.Vector3(), []);
  const leftPosVec = useMemo(() => new THREE.Vector3(), []);
  const tmpPosVec = useMemo(() => new THREE.Vector3(), []);
  const defaultCamPos = useMemo(() => new THREE.Vector3(0, 1.38, 0.48), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const updateArcGeometry = (line: THREE.Line, start: THREE.Vector3, end: THREE.Vector3, t: number, wobble: number) => {
    const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
    const count = posAttr.count;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const x = THREE.MathUtils.lerp(start.x, end.x, u);
      const y = THREE.MathUtils.lerp(start.y, end.y, u) + Math.sin(u * Math.PI) * 0.04;
      const z = THREE.MathUtils.lerp(start.z, end.z, u);
      const env = Math.sin(u * Math.PI);
      const jitter = wobble * env * Math.sin(u * 14 + t * 12);
      posAttr.setXYZ(i, x + jitter * 0.4, y + jitter, z + jitter * 0.4);
    }
    posAttr.needsUpdate = true;
  };

  useFrame((state, _delta, xrFrame) => {
    const t = state.clock.getElapsedTime();

    // Smoothly frame instrument on desktop/mobile (never touch camera in XR!)
    if (!state.gl.xr.isPresenting) {
      state.camera.position.lerp(defaultCamPos, 0.06);
      state.camera.lookAt(0, 1.12, -0.58);
    }

    if (!pitchAntennaRef.current || !volumeAntennaRef.current) return;
    pitchAntennaRef.current.getWorldPosition(pitchWorldVec);
    volumeAntennaRef.current.getWorldPosition(volumeWorldVec);

    let pitchNorm = pitchNormRef.current;
    let volumeNorm = 0;
    let pitchDist: number | null = null;
    let volumeDist: number | null = null;
    let inputMode: ThereminTelemetry['inputMode'] = pointerNormRef.current.isTouch ? 'touch' : 'desktop';
    let showRightBeam = false;
    let showLeftBeam = false;

    const isPresenting = state.gl.xr.isPresenting;

    if (isPresenting && xrFrame) {
      const session = state.gl.xr.getSession();
      const refSpace = state.gl.xr.getReferenceSpace();
      let hasRight = false;
      let hasLeft = false;
      let anyHand = false;

      if (session && refSpace) {
        for (const source of session.inputSources) {
          const res = getInputSourceWorldPos(source, xrFrame, refSpace, tmpPosVec);
          if (!res.found) continue;
          if (res.isHand) anyHand = true;

          if (source.handedness === 'right') {
            rightPosVec.copy(tmpPosVec);
            hasRight = true;
          } else if (source.handedness === 'left') {
            leftPosVec.copy(tmpPosVec);
            hasLeft = true;
          } else if (!hasRight) {
            // Unhanded single controller/hand fallback -> drives right/pitch + height volume
            rightPosVec.copy(tmpPosVec);
            hasRight = true;
          }
        }
      }

      inputMode = anyHand ? 'xr-hands' : 'xr-controllers';

      if (hasRight) {
        // Compute horizontal + radial proximity to the vertical Pitch Antenna
        const dx = rightPosVec.x - pitchWorldVec.x;
        const dz = rightPosVec.z - pitchWorldVec.z;
        const dy = Math.max(0, Math.abs(rightPosVec.y - pitchWorldVec.y) - 0.24);
        pitchDist = Math.sqrt(dx * dx + dz * dz + dy * dy);

        const normDist = THREE.MathUtils.clamp(
          (pitchDist - PITCH_MIN_DIST_M) / (PITCH_MAX_DIST_M - PITCH_MIN_DIST_M),
          0,
          1
        );
        // Closer to Pitch Antenna -> Higher Pitch (authentic theremin physics!)
        pitchNorm = Math.pow(1 - normDist, 1.25);
        showRightBeam = pitchDist < PITCH_MAX_DIST_M + 0.15;
      }

      if (hasLeft) {
        // Distance to Horizontal Volume Loop: touching/very close -> quiet; lifting up -> louder!
        volumeDist = leftPosVec.distanceTo(volumeWorldVec);
        const normVol = THREE.MathUtils.clamp(
          (volumeDist - VOLUME_MIN_DIST_M) / (VOLUME_MAX_DIST_M - VOLUME_MIN_DIST_M),
          0,
          1
        );
        volumeNorm = normVol;
        showLeftBeam = volumeDist < VOLUME_MAX_DIST_M + 0.25;
      } else if (hasRight && pitchDist !== null && pitchDist < PITCH_MAX_DIST_M + 0.15) {
        // Single-hand / single-controller ergonomic fallback (e.g. XREAL Aura 1-hand play):
        // Pitch from proximity to pitch antenna, Volume swells smoothly when hand is in the active field
        const fieldPresence = THREE.MathUtils.clamp(1 - (pitchDist - 0.1) / 0.65, 0, 1);
        const verticalBoost = THREE.MathUtils.clamp((rightPosVec.y - (pitchWorldVec.y - 0.25)) / 0.45, 0.25, 1);
        volumeNorm = fieldPresence > 0.05 ? verticalBoost : 0;
      } else {
        volumeNorm = 0;
      }
    } else if (entered) {
      // Desktop & Mobile Touch Studio Fallback (Visualized as 3D virtual ether hand orbs in front of antennas!)
      const activeTouchOrDrag = pointerDownRef.current || desktopHoverMode;
      const px = pointerNormRef.current.x; // 0 (left) -> 1 (right, near pitch antenna)
      const py = pointerNormRef.current.y; // 0 (bottom, quiet) -> 1 (top, loud)

      // Map pointer X directly to virtual right-hand distance from the Pitch Antenna
      const virtPitchDist = THREE.MathUtils.lerp(PITCH_MAX_DIST_M, PITCH_MIN_DIST_M, px);
      const virtVolDist = THREE.MathUtils.lerp(VOLUME_MIN_DIST_M, VOLUME_MAX_DIST_M, py);
      pitchDist = virtPitchDist;
      volumeDist = virtVolDist;

      pitchNorm = px;
      volumeNorm = activeTouchOrDrag ? Math.max(0.06, py) : 0;

      // Place virtual orbs in 3D space so desktop/mobile players see authentic hand-to-antenna proximity!
      rightPosVec.set(
        pitchWorldVec.x - (1 - px) * 0.42,
        pitchWorldVec.y - 0.05 + (py - 0.5) * 0.22,
        pitchWorldVec.z + 0.14
      );
      leftPosVec.set(
        volumeWorldVec.x,
        volumeWorldVec.y + 0.03 + py * 0.34,
        volumeWorldVec.z + 0.04
      );
      showRightBeam = activeTouchOrDrag;
      showLeftBeam = activeTouchOrDrag;
    }

    pitchNormRef.current = pitchNorm;
    volumeNormRef.current = audio.isMuted ? 0 : volumeNorm;

    const audioOut = audio.setProximityAudio(pitchNorm, volumeNorm);
    noteColorRef.current = audioOut.color;

    // Update 3D Hand/Controller Proximity Orbs & Capacitive Energy Beams
    if (rightOrbRef.current) {
      rightOrbRef.current.visible = showRightBeam;
      if (showRightBeam) {
        rightOrbRef.current.position.copy(rightPosVec);
        const s = 0.75 + pitchNorm * 0.65;
        rightOrbRef.current.scale.setScalar(s);
        ((rightOrbRef.current.material as THREE.MeshBasicMaterial).color).set(audioOut.color);
      }
    }
    if (leftOrbRef.current) {
      leftOrbRef.current.visible = showLeftBeam;
      if (showLeftBeam) {
        leftOrbRef.current.position.copy(leftPosVec);
        const s = 0.65 + volumeNorm * 0.75;
        leftOrbRef.current.scale.setScalar(s);
      }
    }

    pitchBeam.visible = showRightBeam && !audio.isMuted && volumeNorm > 0.02;
    if (pitchBeam.visible) {
      updateArcGeometry(pitchBeam, pitchWorldVec, rightPosVec, t, calmMotion ? 0.003 : 0.012 * (0.4 + volumeNorm));
      (pitchBeam.material as THREE.LineBasicMaterial).color.set(audioOut.color);
    }

    volumeBeam.visible = showLeftBeam && !audio.isMuted && volumeNorm > 0.02;
    if (volumeBeam.visible) {
      updateArcGeometry(volumeBeam, volumeWorldVec, leftPosVec, t, calmMotion ? 0.003 : 0.01 * volumeNorm);
    }

    // Subtle Rim Light Reaction (Calm-motion safe)
    if (accentLightRef.current) {
      tmpColor.set(audioOut.color);
      accentLightRef.current.color.lerp(tmpColor, 0.12);
      const targetIntensity = audio.isMuted ? 2.0 : 2.5 + volumeNorm * (calmMotion ? 1.5 : 5.5);
      accentLightRef.current.intensity = THREE.MathUtils.lerp(accentLightRef.current.intensity, targetIntensity, 0.12);
    }

    // Throttled HUD telemetry update (~15Hz — crisp UI without GC or React thrash)
    const nowMs = performance.now();
    if (nowMs - lastTelemetryPushRef.current > 65) {
      lastTelemetryPushRef.current = nowMs;
      const activeSound = !audio.isMuted && volumeNorm > 0.02;
      const nextNote = activeSound ? audioOut.note : '--';
      const nextFreq = activeSound ? `${Math.round(audioOut.frequency)} Hz` : '--- Hz';
      setDisplayNote((prev) => (prev === nextNote ? prev : nextNote));
      setDisplayFreq((prev) => (prev === nextFreq ? prev : nextFreq));

      onTelemetry({
        frequency: audioOut.frequency,
        note: audioOut.note,
        cents: audioOut.cents,
        pitchNorm,
        volumeNorm: activeSound ? volumeNorm : 0,
        pitchDistMeters: pitchDist,
        volumeDistMeters: volumeDist,
        inputMode,
        isActive: activeSound,
      });
    }
  });

  return (
    <group>
      {/* Pure Black Background in Optical AR (XREAL Aura: Black = Transparent!) */}
      <color attach="background" args={[opticalAr ? '#000000' : '#050711']} />
      {!opticalAr && <fog attach="fog" args={['#050711', 2.5, 14]} />}

      {/* Studio 3-Point + Rim Lighting */}
      <ambientLight intensity={opticalAr ? 1.15 : 0.65} color="#f1f5f9" />
      <directionalLight position={[1.5, 3.2, 2.2]} intensity={1.8} color="#fff7ed" castShadow />
      <pointLight position={[-2, 2.4, -1]} intensity={3.2} color="#38bdf8" />
      <spotLight
        ref={accentLightRef}
        position={[0.4, 2.8, 1.8]}
        angle={0.7}
        penumbra={0.9}
        intensity={3}
        color="#22d3ee"
      />

      {/* Ergonomic Theremin Instrument Cluster (1.0m height, 0.58m forward reach) */}
      <group ref={instrumentGroupRef} position={[0, 0.98, -0.58]}>
        <ThereminModel
          pitchAntennaRef={pitchAntennaRef}
          volumeAntennaRef={volumeAntennaRef}
          isMuted={audio.isMuted}
          toggleMute={audio.toggleMute}
          waveform={audio.waveform}
          setWaveform={audio.setWaveform}
          filterNorm={audio.filterNorm}
          onFilterChange={audio.setFilterNorm}
          delayMix={audio.delayMix}
          onDelayChange={audio.setDelayMix}
          pitchNormRef={pitchNormRef}
          volumeNormRef={volumeNormRef}
          noteColorRef={noteColorRef}
          calmMotion={calmMotion}
          opticalAr={opticalAr}
        />

        <WaveformVisualizer
          analyser={audio.analyserNode}
          noteColorRef={noteColorRef}
          noteText={displayNote}
          freqText={displayFreq}
          volumeNormRef={volumeNormRef}
          isMuted={audio.isMuted}
          opticalAr={opticalAr}
        />
      </group>

      {/* World-Space Hand / Controller Proximity Orbs & Capacitive Energy Beams */}
      <mesh ref={rightOrbRef} visible={false}>
        <sphereGeometry args={[0.022, 20, 20]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.9} />
      </mesh>
      <mesh ref={leftOrbRef} visible={false}>
        <sphereGeometry args={[0.022, 20, 20]} />
        <meshBasicMaterial color="#38f29c" transparent opacity={0.9} />
      </mesh>
      <primitive object={pitchBeam} />
      <primitive object={volumeBeam} />

      {/* Ground Reference Floor (Hidden in Optical AR so real-world floor shows cleanly) */}
      {!opticalAr && (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[28, 28]} />
            <meshStandardMaterial color="#05070e" roughness={0.9} metalness={0.15} />
          </mesh>
          <gridHelper args={[16, 24, '#1e293b', '#0f172a']} position={[0, 0.002, 0]} />
        </group>
      )}
    </group>
  );
};
