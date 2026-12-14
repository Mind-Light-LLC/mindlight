import React, { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, MeshDistortMaterial, Stars, Torus } from '@react-three/drei';
import * as THREE from 'three';

// ─── 3D Payment Core Component ──────────────────────────────────────────────
const PaymentCore = ({ mouse }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Group>(null);
  const ring2Ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.x = Math.sin(t * 0.1) * 0.1 + mouse.y * 0.2;
      groupRef.current.rotation.y = t * 0.1 + mouse.x * 0.2;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = t * 0.2;
      ring1Ref.current.rotation.y = t * 0.3;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = -t * 0.15;
      ring2Ref.current.rotation.z = t * 0.25;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Inner dynamic sphere */}
      <Float speed={2} rotationIntensity={0.5} floatIntensity={1}>
        <mesh>
          <sphereGeometry args={[1.2, 64, 64]} />
          <MeshDistortMaterial
            color="#D4AF37"
            transparent
            opacity={0.15}
            distort={0.4}
            speed={2}
            emissive="#D4AF37"
            emissiveIntensity={0.2}
          />
        </mesh>
      </Float>

      {/* Orbital Rings representing sovereign routing & capital flow */}
      <group ref={ring1Ref}>
        <Torus args={[2.5, 0.02, 16, 100]}>
          <meshStandardMaterial
            color="#D4AF37"
            transparent
            opacity={0.4}
            metalness={0.8}
            roughness={0.2}
          />
        </Torus>
        <Torus args={[2.5, 0.01, 16, 100]} rotation={[Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color="#fff" transparent opacity={0.1} />
        </Torus>
      </group>

      <group ref={ring2Ref}>
        <Torus args={[3.2, 0.015, 16, 100]}>
          <meshStandardMaterial color="#D4AF37" transparent opacity={0.2} />
        </Torus>
      </group>
    </group>
  );
};

const PaymentScene = ({ mouse }) => (
  <Canvas
    camera={{ position: [0, 0, 7], fov: 45 }}
    style={{ width: '100%', height: '100%' }}
    gl={{ antialias: true, alpha: true }}
  >
    <color attach="background" args={['#0a0808']} />
    <ambientLight intensity={0.2} />
    <pointLight position={[10, 10, 10]} intensity={0.6} color="#D4AF37" />
    <pointLight position={[-10, -10, -10]} intensity={0.2} color="#fff" />
    <Suspense fallback={null}>
      <PaymentCore mouse={mouse} />
      <Stars radius={20} depth={50} count={1000} factor={4} saturation={0} fade speed={0.5} />
    </Suspense>
  </Canvas>
);

export default PaymentScene;
