
import React, { useRef, Suspense } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF, Float, MeshDistortMaterial } from '@react-three/drei';

function RotatingLogo() {
    const { scene } = useGLTF('https://raw.githack.com/WarrenRe/Model/master/urbanmasque_logoshiny.glb');
    const groupRef = useRef<THREE.Group>(null);

    useFrame((state, delta) => {
        if (groupRef.current) {
            groupRef.current.rotation.y += delta * 0.4;
        }
    });

    return (
        <primitive 
            ref={groupRef}
            object={scene} 
            scale={1.8} 
            position={[0, 0, 0]} // Raised to be in front of camera
        />
    );
}

function LoadingFallback() {
    const meshRef = useRef<THREE.Mesh>(null);
    useFrame((state) => {
        if (meshRef.current) {
            meshRef.current.rotation.x = state.clock.getElapsedTime() * 0.5;
            meshRef.current.rotation.y = state.clock.getElapsedTime() * 0.3;
        }
    });
    return (
        <mesh ref={meshRef}>
            <torusKnotGeometry args={[0.5, 0.15, 128, 16]} />
            <MeshDistortMaterial color="#9333ea" speed={2} distort={0.4} radius={1} />
        </mesh>
    );
}

export function LoadingScene() {
    return (
        <group>
            <color attach="background" args={['#050505']} />
            <ambientLight intensity={1.5} />
            <spotLight position={[5, 10, 5]} angle={0.25} penumbra={1} intensity={20} color="#ffffff" />
            <pointLight position={[-3, 2, 2]} color="#9333ea" intensity={10} />
            
            <Float speed={2} rotationIntensity={1} floatIntensity={1.5}>
                <Suspense fallback={<LoadingFallback />}>
                    <RotatingLogo />
                </Suspense>
            </Float>

            <gridHelper args={[20, 20, '#111', '#080808']} position={[0, -2, 0]} />
        </group>
    );
}

interface LoadingUIProps {
    progress: number;
    isXRSupported: boolean | null;
}

export function LoadingUI({ progress, isXRSupported }: LoadingUIProps) {
    return (
        <div className="relative w-full h-full flex flex-col justify-center items-center overflow-hidden">
            <div className="relative w-full h-3/4 flex flex-col items-center justify-center">
                {isXRSupported === false && (
                    <div className="absolute top-12 z-20 animate-pulse px-6 py-3 bg-red-600/20 border border-red-500/40 rounded-xl backdrop-blur-md">
                        <p className="text-red-400 text-sm font-black tracking-[0.3em] uppercase text-center">
                            Hardware Incompatible
                        </p>
                    </div>
                )}
                <div className="absolute bottom-4 left-0 w-full text-center px-4">
                    <h1 className="text-4xl sm:text-5xl md:text-7xl font-black tracking-[0.25em] text-white uppercase drop-shadow-[0_0_25px_rgba(147,51,234,0.6)] italic">
                        Ether-Hands
                    </h1>
                </div>
            </div>
            <div className="relative w-5/6 sm:w-1/3 mb-20 text-center">
                <p className="text-[10px] mb-4 text-purple-300 font-black tracking-[0.5em] uppercase opacity-80">
                    {isXRSupported === false 
                        ? 'Please switch to an XR-enabled device' 
                        : (progress < 100 ? 'Synchronizing Void...' : 'Harmonics Aligned')}
                </p>
                <div className="w-full bg-white/10 rounded-full h-[2px] overflow-hidden">
                    <div 
                        className="bg-gradient-to-r from-transparent via-purple-500 to-transparent h-full transition-all duration-1000 ease-in-out" 
                        style={{ width: isXRSupported === false ? '100%' : `${progress}%` }}
                    ></div>
                </div>
            </div>
        </div>
    );
}

useGLTF.preload('https://raw.githack.com/WarrenRe/Model/master/urbanmasque_logoshiny.glb');
