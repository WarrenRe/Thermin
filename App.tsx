import React, { Suspense, useState, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { ThereminScene } from './components/ThereminExperience';
import { useThereminAudio } from './hooks/useThereminAudio';
import { SCALE_OPTIONS, WAVEFORM_OPTIONS } from './constants';
import { ScaleMode, ThereminTelemetry, Waveform } from './types';

const xrStore = createXRStore({
  hand: true,
  controller: true,
});

function SceneFallback() {
  return (
    <mesh position={[0, 1.1, -0.6]}>
      <octahedronGeometry args={[0.08]} />
      <meshBasicMaterial color="#22d3ee" wireframe />
    </mesh>
  );
}

const INITIAL_TELEMETRY: ThereminTelemetry = {
  frequency: 220,
  note: '--',
  cents: 0,
  pitchNorm: 0.35,
  volumeNorm: 0,
  pitchDistMeters: null,
  volumeDistMeters: null,
  inputMode: 'desktop',
  isActive: false,
};

export default function App(): React.ReactElement {
  const audio = useThereminAudio();

  const [entered, setEntered] = useState(false);
  const [arSupported, setArSupported] = useState(false);
  const [vrSupported, setVrSupported] = useState(false);
  const [opticalAr, setOpticalAr] = useState(false);
  const [calmMotion, setCalmMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [desktopHoverMode, setDesktopHoverMode] = useState(false);
  const [rackOpen, setRackOpen] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [heightNudge, setHeightNudge] = useState({ nonce: 0, delta: 0 });
  const [distanceNudge, setDistanceNudge] = useState({ nonce: 0, delta: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [telemetry, setTelemetry] = useState<ThereminTelemetry>(INITIAL_TELEMETRY);
  const [xrError, setXrError] = useState<string | null>(null);

  // Detect WebXR AR (XREAL Aura / Android XR / Quest Passthrough) & VR capabilities cleanly
  useEffect(() => {
    const xrNav = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xrNav) return;
    xrNav.isSessionSupported('immersive-ar').then(setArSupported).catch(() => setArSupported(false));
    xrNav.isSessionSupported('immersive-vr').then(setVrSupported).catch(() => setVrSupported(false));
  }, []);

  useEffect(() => {
    document.body.classList.toggle('optical-ar', opticalAr);
  }, [opticalAr]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const launchStudio = useCallback(
    (mode: 'desktop' | 'ar' | 'vr') => {
      setXrError(null);
      audio.unlockAudio();
      setEntered(true);

      if (mode === 'ar') {
        setOpticalAr(true);
        xrStore.enterAR().catch((err: unknown) => {
          console.warn('AR session unavailable:', err);
          setXrError('AR headset session unavailable — Studio mode is active.');
        });
      } else if (mode === 'vr') {
        xrStore.enterVR().catch((err: unknown) => {
          console.warn('VR session unavailable:', err);
          setXrError('VR headset session unavailable — Studio mode is active.');
        });
      }
    },
    [audio]
  );

  // Global keyboard shortcuts (W3C XAUR accessibility & desktop play)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!entered) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        audio.toggleMute();
      } else if (key === '1') {
        audio.setWaveform(Waveform.CLASSIC);
      } else if (key === '2') {
        audio.setWaveform(Waveform.ETHER);
      } else if (key === '3') {
        audio.setWaveform(Waveform.ANALOG);
      } else if (key === '4') {
        audio.setWaveform(Waveform.PULSE);
      } else if (key === 's') {
        const idx = SCALE_OPTIONS.findIndex((s) => s.id === audio.scaleMode);
        const next = SCALE_OPTIONS[(idx + 1) % SCALE_OPTIONS.length].id;
        audio.setScaleMode(next);
      } else if (key === 'o') {
        setOpticalAr((prev) => !prev);
      } else if (key === 'r') {
        setCalmMotion((prev) => !prev);
      } else if (key === 'c') {
        setRecenterNonce((n) => n + 1);
      } else if (key === '[') {
        setHeightNudge((prev) => ({ nonce: prev.nonce + 1, delta: -0.08 }));
      } else if (key === ']') {
        setHeightNudge((prev) => ({ nonce: prev.nonce + 1, delta: 0.08 }));
      } else if (key === '-') {
        setDistanceNudge((prev) => ({ nonce: prev.nonce + 1, delta: -0.08 }));
      } else if (key === '=') {
        setDistanceNudge((prev) => ({ nonce: prev.nonce + 1, delta: 0.08 }));
      } else if (key === 'k') {
        setRackOpen((prev) => !prev);
      } else if (key === 'f') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entered, audio, toggleFullscreen]);

  const pitchDistLabel =
    telemetry.pitchDistMeters !== null ? `${Math.round(telemetry.pitchDistMeters * 100)} cm` : '--';
  const volDistLabel =
    telemetry.volumeDistMeters !== null ? `${Math.round(telemetry.volumeDistMeters * 100)} cm` : '--';

  return (
    <div className="w-screen h-screen bg-black relative overflow-hidden select-none">
      {/* Persistent 3D WebXR + Desktop Canvas */}
      <Canvas
        shadows
        camera={{ position: [0, 1.38, 0.48], fov: 56 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <XR store={xrStore}>
          <Suspense fallback={<SceneFallback />}>
            <ThereminScene
              audio={audio}
              entered={entered}
              opticalAr={opticalAr}
              calmMotion={calmMotion}
              desktopHoverMode={desktopHoverMode}
              recenterNonce={recenterNonce}
              heightNudge={heightNudge}
              distanceNudge={distanceNudge}
              onTelemetry={setTelemetry}
            />
          </Suspense>
        </XR>
      </Canvas>

      {/* Privacy-First Gesture-Gated Entry Portal (Desktop, Mobile & XR Friendly) */}
      {!entered && (
        <main
          className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#050711]/90 backdrop-blur-xl"
          aria-label="Ether-Hands WebXR Theremin Entry Portal"
        >
          <div className="spatial-glass rounded-3xl max-w-lg w-full p-7 text-center">
            <h1 className="font-display text-4xl sm:text-5xl font-black tracking-tight text-white mb-2 leading-none">
              ETHER-<span className="text-cyan-400">HANDS</span>
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed mb-5">
              Spatial WebXR Theremin. Bring your <strong className="text-white">right hand / controller</strong> near
              the vertical Pitch Antenna to raise notes, and lift your <strong className="text-white">left hand</strong>{' '}
              above the Volume Loop to swell loudness. Audio synthesis runs{' '}
              <strong className="text-white">100% locally in your browser</strong>—zero mic access, zero tracking.
            </p>

            <div className="flex flex-col gap-2.5">
              {arSupported && (
                <button
                  type="button"
                  onClick={() => launchStudio('ar')}
                  className="pill-btn w-full py-3 text-sm font-bold tracking-wider !bg-cyan-500/25 !border-cyan-400/80 hover:!bg-cyan-400/35 text-cyan-50"
                >
                  Enter Optical AR / Passthrough
                </button>
              )}

              {vrSupported && (
                <button
                  type="button"
                  onClick={() => launchStudio('vr')}
                  className="pill-btn w-full py-3 text-sm font-bold tracking-wider !bg-purple-500/25 !border-purple-400/80 hover:!bg-purple-400/35 text-purple-50"
                >
                  Enter Immersive VR
                </button>
              )}

              <button
                type="button"
                onClick={() => launchStudio('desktop')}
                className={`pill-btn w-full py-3 text-xs sm:text-sm font-bold tracking-wider ${
                  !arSupported && !vrSupported
                    ? '!bg-cyan-500/25 !border-cyan-400/80 hover:!bg-cyan-400/35 text-cyan-50'
                    : 'text-slate-200'
                }`}
              >
                Launch Touch &amp; Desktop Studio
              </button>
            </div>

            <p className="text-[11px] font-mono-tech text-slate-400 mt-4">
              {arSupported || vrSupported
                ? 'WEBXR HEADSET DETECTED · HAND & CONTROLLER PROXIMITY READY'
                : 'DESKTOP / MOBILE READY · DRAG OR HOVER TO PLAY VIRTUAL ANTENNAS'}
            </p>

            <p
              className="text-right text-[10px] text-slate-400/90 mt-3"
              style={{ fontFamily: "'Courier New', Courier, monospace" }}
            >
              an Urbanmasque experience
            </p>
          </div>
        </main>
      )}

      {/* Active Experience HUD */}
      {entered && (
        <>
          {/* Compact Single-Row Spatial Top Bar */}
          <header className="fixed top-3 left-3 right-3 sm:top-4 sm:left-5 sm:right-5 z-40 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={audio.toggleMute}
                aria-pressed={!audio.isMuted}
                className={`pill-btn !min-h-[34px] ${
                  audio.isMuted
                    ? '!bg-rose-950/85 !border-rose-400/75 text-rose-100'
                    : '!bg-emerald-500/90 !border-emerald-300 text-slate-950 font-bold'
                }`}
                title="Toggle Theremin Audio (Space)"
              >
                {audio.isMuted ? 'Sound: OFF' : 'Sound: ON'}
              </button>

              <div className="spatial-glass rounded-full px-3 py-1.5 hidden sm:flex items-center gap-2.5 text-[11px] font-mono-tech">
                <span className="font-bold text-white min-w-[34px]">
                  {telemetry.isActive ? telemetry.note : '--'}
                </span>
                <span className="text-cyan-300 min-w-[54px]">
                  {telemetry.isActive ? `${Math.round(telemetry.frequency)} Hz` : '--- Hz'}
                </span>
                <span className="text-slate-400 hidden md:inline">
                  P:{pitchDistLabel} · V:{volDistLabel}
                </span>
              </div>
            </div>

            <nav
              className="spatial-glass rounded-full p-1 flex items-center gap-1 pointer-events-auto"
              aria-label="Display & XR Comfort Controls"
            >
              <button
                type="button"
                onClick={() => setOpticalAr((prev) => !prev)}
                aria-pressed={opticalAr}
                className="pill-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[10px]"
                title="Pure-black transparent mode for XREAL Aura Optical AR (O)"
              >
                Aura<span className="hidden sm:inline">&nbsp;AR</span>
              </button>
              <button
                type="button"
                onClick={() => setCalmMotion((prev) => !prev)}
                aria-pressed={calmMotion}
                className="pill-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[10px]"
                title="Calm lighting & steady visuals (R)"
              >
                Calm
              </button>
              <button
                type="button"
                onClick={() => setHeightNudge((prev) => ({ nonce: prev.nonce + 1, delta: -0.08 }))}
                className="pill-btn !min-h-[30px] !px-2 !text-[10px]"
                title="Lower Theremin height ([)"
                aria-label="Lower Theremin height"
              >
                ▼
              </button>
              <button
                type="button"
                onClick={() => setHeightNudge((prev) => ({ nonce: prev.nonce + 1, delta: 0.08 }))}
                className="pill-btn !min-h-[30px] !px-2 !text-[10px]"
                title="Raise Theremin height (])"
                aria-label="Raise Theremin height"
              >
                ▲
              </button>
              <button
                type="button"
                onClick={() => setRecenterNonce((n) => n + 1)}
                className="pill-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[10px]"
                title="Recenter Theremin in front of you (C)"
              >
                Center
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="pill-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11px]"
                aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                title="Toggle Fullscreen (F)"
              >
                {isFullscreen ? '⤢' : '⛶'}
              </button>
            </nav>
          </header>

          {/* XR Status Toast (if user clicked AR/VR without headset attached) */}
          {xrError && (
            <div
              role="status"
              aria-live="polite"
              className="spatial-glass fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-full px-4 py-2 text-xs text-amber-200 border-amber-400/60"
            >
              {xrError}
            </div>
          )}

          {/* Bottom Spatial Action Bar (Minimal footprint so instrument stays center stage) */}
          <div className="fixed bottom-4 left-3 right-3 sm:left-5 sm:right-5 z-40 flex items-end justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setDesktopHoverMode((prev) => !prev)}
                aria-pressed={desktopHoverMode}
                className="pill-btn spatial-glass !text-[10px]"
                title="Switch between Drag/Hold to play vs Free Hover play on desktop"
              >
                {desktopHoverMode ? 'Play: Hover' : 'Play: Hold/Drag'}
              </button>

              {arSupported && (
                <button
                  type="button"
                  onClick={() => launchStudio('ar')}
                  className="pill-btn spatial-glass !text-[10px] !border-cyan-400/70 text-cyan-200"
                >
                  Enter AR
                </button>
              )}
              {vrSupported && (
                <button
                  type="button"
                  onClick={() => launchStudio('vr')}
                  className="pill-btn spatial-glass !text-[10px] !border-purple-400/70 text-purple-200"
                >
                  Enter VR
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setRackOpen((prev) => !prev)}
              aria-expanded={rackOpen}
              className="pill-btn spatial-glass pointer-events-auto !px-4 !text-[11px]"
              title="Toggle Synth Rack Controls (K)"
            >
              {rackOpen ? 'Close Rack' : 'Synth Rack'}
            </button>
          </div>

          {/* Responsive Synth Rack Drawer (Bottom Sheet on Mobile | Side Card on Desktop) */}
          {rackOpen && (
            <aside
              aria-label="Theremin Synth Controls"
              className="spatial-glass fixed z-50 bottom-16 left-3 right-3 sm:left-auto sm:right-5 sm:w-80 rounded-2xl p-4 space-y-3.5 max-h-[58vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                <h2 className="font-display text-xs font-bold tracking-widest uppercase text-cyan-300">
                  Synth Rack
                </h2>
                <span className="font-mono-tech text-[10px] text-slate-400 uppercase">
                  {telemetry.inputMode}
                </span>
              </div>

              {/* Timbre Selector */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Timbre (Keys 1–4)
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {WAVEFORM_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => audio.setWaveform(opt.id)}
                      aria-pressed={audio.waveform === opt.id}
                      className="pill-btn !min-h-[30px] !px-2 !text-[10px]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scale Quantize Selector */}
              <div>
                <label
                  htmlFor="scale-select"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5"
                >
                  Pitch Scale Snap (S)
                </label>
                <select
                  id="scale-select"
                  value={audio.scaleMode}
                  onChange={(e) => audio.setScaleMode(e.target.value as ScaleMode)}
                  className="w-full rounded-xl bg-slate-950/90 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  {SCALE_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Glow (Filter), Echo (Delay), Vibrato, Master Volume */}
              <div className="space-y-2.5 text-xs">
                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Glow (Warmth Filter)</span>
                    <span className="font-mono-tech text-cyan-300">{Math.round(audio.filterNorm * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={audio.filterNorm}
                    onChange={(e) => audio.setFilterNorm(parseFloat(e.target.value))}
                    className="ether-range w-full"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Echo (Spatial Delay)</span>
                    <span className="font-mono-tech text-purple-300">{Math.round(audio.delayMix * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={audio.delayMix}
                    onChange={(e) => audio.setDelayMix(parseFloat(e.target.value))}
                    className="ether-range w-full"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Vibrato Shimmer</span>
                    <span className="font-mono-tech text-cyan-300">{Math.round(audio.vibratoDepth * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={audio.vibratoDepth}
                    onChange={(e) => audio.setVibratoDepth(parseFloat(e.target.value))}
                    className="ether-range w-full"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Master Ceiling</span>
                    <span className="font-mono-tech text-emerald-300">{Math.round(audio.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={audio.masterVolume}
                    onChange={(e) => audio.setMasterVolume(parseFloat(e.target.value))}
                    className="ether-range w-full"
                  />
                </label>
              </div>

              <p className="text-[10px] text-slate-400 leading-relaxed border-t border-slate-700/60 pt-2">
                XR: Auto-centers on launch (seated or standing). Press B/Y or Thumbstick Click to recenter, Left Stick for Height, Right Stick for Distance/Angle, A/X for Sound, or tap the 3D bar under the deck. Keys: Space = Sound, C = Center, [ / ] = Height, - / = = Distance.
              </p>
            </aside>
          )}
        </>
      )}
    </div>
  );
}
