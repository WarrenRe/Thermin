
import React, { Suspense, useState, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { LoadingUI, LoadingScene } from './components/LoadingScreen';
import { ThereminUI, ThereminScene } from './components/ThereminExperience';

const xrStore = createXRStore({
  hand: true,
  controller: true,
});

function GlobalFallback() {
  return (
    <mesh>
      <sphereGeometry args={[0.1]} />
      <meshBasicMaterial color="#9333ea" />
    </mesh>
  );
}

export default function App(): React.ReactElement {
  const [view, setView] = useState<'loading' | 'experience'>('loading');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isXRSupported, setIsXRSupported] = useState<boolean | null>(null);

  useEffect(() => {
    if ('xr' in navigator) {
      (navigator as any).xr.isSessionSupported('immersive-vr')
        .then((supported: boolean) => setIsXRSupported(supported))
        .catch(() => setIsXRSupported(false));
    } else {
      setIsXRSupported(false);
    }

    const timer = setTimeout(() => {
      setIsLoaded(true);
      if (isXRSupported !== false) {
        setTimeout(() => setView('experience'), 1000);
      }
    }, 3500);

    return () => clearTimeout(timer);
  }, [isXRSupported]);

  const handleEnterVR = useCallback(() => {
    xrStore.enterVR();
  }, []);

  return (
    <div className="w-screen h-screen bg-black relative overflow-hidden">
      {/* 2D HUD/Overlay Layer */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        {view === 'loading' ? (
          <LoadingUI progress={isLoaded ? 100 : 45} isXRSupported={isXRSupported} />
        ) : (
          <ThereminUI onEnterVR={handleEnterVR} />
        )}
      </div>

      {/* Persistent 3D Layer */}
      <Canvas
        shadows
        camera={{ position: [0, 1.6, 2], fov: 60 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <XR store={xrStore}>
          <Suspense fallback={<GlobalFallback />}>
            {view === 'loading' ? (
              <LoadingScene key="loading" />
            ) : (
              <ThereminScene key="experience" />
            )}
          </Suspense>
        </XR>
      </Canvas>
    </div>
  );
}
