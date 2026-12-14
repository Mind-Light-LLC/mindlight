import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';

function supportsWebGL() {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  try {
    return Boolean(
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl') ||
      canvas.getContext('webgl2'),
    );
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn('BrandShowcaseCanvas disabled after WebGL failure.', error);
  }

  render() {
    if (this.state.failed) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

const GoldParticleField = ({ count = 200 }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const particles = useMemo(() => {
    const temp = [];
    for (let i = 0; i < count; i++) {
      const t = Math.random() * 100;
      const factor = 20 + Math.random() * 100;
      const speed = 0.005 + Math.random() / 400;
      const xFactor = -50 + Math.random() * 100;
      const yFactor = -50 + Math.random() * 100;
      const zFactor = -30 + Math.random() * 60;
      temp.push({ t, factor, speed, xFactor, yFactor, zFactor, mx: 0, my: 0 });
    }
    return temp;
  }, [count]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    if (!meshRef.current) return;
    particles.forEach((particle, i) => {
      let { t, factor, speed, xFactor, yFactor, zFactor } = particle;
      t = particle.t += speed / 2;
      const s = Math.cos(t) * 0.3 + 0.7;
      particle.mx += (state.mouse.x * state.viewport.width - particle.mx) * 0.01;
      particle.my += (state.mouse.y * state.viewport.height - particle.my) * 0.01;

      const x = (xFactor + Math.cos(t / 10) * factor + particle.mx) / 12;
      const y = (yFactor + Math.sin(t / 10) * factor + particle.my) / 12;
      const z = (zFactor + Math.cos(t / 10) * factor) / 12;

      dummy.position.set(x, y, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(s * 5, s * 5, s * 5);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[0.025, 12, 12]} />
      <meshStandardMaterial
        color="#D4AF37"
        emissive="#D4AF37"
        emissiveIntensity={0.8}
        metalness={1}
        roughness={0.2}
      />
    </instancedMesh>
  );
};

const OrbitRing = () => {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.5 + 0.8;
    ref.current.rotation.y = state.clock.elapsedTime * 0.15;
  });

  return (
    <mesh ref={ref} position={[0, 0, 0]}>
      <torusGeometry args={[2.5, 0.012, 16, 100]} />
      <meshStandardMaterial
        color="#D4AF37"
        emissive="#D4AF37"
        emissiveIntensity={1.2}
        metalness={1}
        roughness={0}
        transparent
        opacity={0.3}
      />
    </mesh>
  );
};

const OrbitRing2 = () => {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.rotation.x = Math.cos(state.clock.elapsedTime * 0.2) * 0.6 + 1.2;
    ref.current.rotation.y = -state.clock.elapsedTime * 0.1;
  });

  return (
    <mesh ref={ref} position={[0, 0, 0]}>
      <torusGeometry args={[3.2, 0.008, 16, 100]} />
      <meshStandardMaterial
        color="#D4AF37"
        emissive="#D4AF37"
        emissiveIntensity={0.8}
        metalness={1}
        roughness={0}
        transparent
        opacity={0.2}
      />
    </mesh>
  );
};

const LightCore = () => {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const scale = 1 + Math.sin(state.clock.elapsedTime * 1.5) * 0.15;
    ref.current.scale.set(scale, scale, scale);
  });

  return (
    <mesh ref={ref} position={[0, 0, 0]}>
      <sphereGeometry args={[0.12, 32, 32]} />
      <meshStandardMaterial
        color="#FFDF00"
        emissive="#D4AF37"
        emissiveIntensity={3}
        metalness={1}
        roughness={0}
      />
    </mesh>
  );
};

export const BrandShowcaseCanvas = () =>
  supportsWebGL() ? (
    <SceneErrorBoundary fallback={null}>
      <Canvas
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 0,
        }}
        gl={{ antialias: true, alpha: true }}
      >
        <PerspectiveCamera makeDefault position={[0, 0, 8]} fov={50} />
        <ambientLight intensity={0.3} />
        <pointLight position={[10, 10, 10]} intensity={1.5} color="#D4AF37" />
        <pointLight position={[-10, -10, -5]} intensity={0.5} color="#FFDF00" />

        <Suspense fallback={null}>
          <Float speed={0.8} rotationIntensity={0.3} floatIntensity={0.4}>
            <GoldParticleField count={250} />
          </Float>
          <OrbitRing />
          <OrbitRing2 />
          <LightCore />
        </Suspense>
      </Canvas>
    </SceneErrorBoundary>
  ) : null;
