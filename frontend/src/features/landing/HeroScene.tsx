/**
 * The one 3D scene: an animated water surface (ripple shader) with a floating droplet.
 * Lazy-loaded only on capable desktops, never under prefers-reduced-motion.
 */
import { Float } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

const vertex = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  varying float vHeight;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float d = distance(uv, uPointer);
    float ripple = sin(d * 38.0 - uTime * 3.2) * 0.06 * exp(-d * 4.0);
    float swell = sin(p.x * 1.6 + uTime * 0.7) * 0.10 + cos(p.y * 2.1 + uTime * 0.55) * 0.08
                + sin((p.x + p.y) * 3.4 + uTime * 1.3) * 0.025;
    p.z += swell + ripple;
    vHeight = p.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  varying float vHeight;
  varying vec2 vUv;
  void main() {
    vec3 deep = vec3(0.016, 0.067, 0.122);
    vec3 mid = vec3(0.031, 0.40, 0.50);
    vec3 crest = vec3(0.55, 0.93, 0.98);
    float h = smoothstep(-0.18, 0.22, vHeight);
    vec3 col = mix(deep, mid, h);
    // caustic-like sparkle lines
    float c = sin(vUv.x * 60.0 + uTime * 1.2 + sin(vUv.y * 22.0 + uTime)) * sin(vUv.y * 54.0 - uTime * 0.9);
    col += crest * pow(max(c, 0.0), 12.0) * 0.55 * h;
    col = mix(col, crest, smoothstep(0.16, 0.28, vHeight) * 0.35);
    float vignette = smoothstep(0.95, 0.35, distance(vUv, vec2(0.5, 0.55)));
    gl_FragColor = vec4(col, vignette * 0.95);
  }
`;

function Water() {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const target = useRef(new THREE.Vector2(0.5, 0.5));
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uPointer: { value: new THREE.Vector2(0.5, 0.5) } }), []);
  const { pointer } = useThree();
  useFrame((_, dt) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value += Math.min(dt, 0.05);
    target.current.set(pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5);
    (mat.current.uniforms.uPointer.value as THREE.Vector2).lerp(target.current, 0.05);
  });
  return (
    <mesh rotation={[-Math.PI / 2.6, 0, 0]} position={[0, -1.1, 0]}>
      <planeGeometry args={[12, 8, 160, 110]} />
      <shaderMaterial ref={mat} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent />
    </mesh>
  );
}

function Droplet() {
  const geometry = useMemo(() => {
    // Lathe a droplet profile: round bottom, pointed top.
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = t * Math.PI;
      const r = Math.sin(a) * (1 - t * 0.55) * 0.62;
      pts.push(new THREE.Vector2(Math.max(r, 0.0001), -Math.cos(a) * 0.75 + t * 0.55));
    }
    const g = new THREE.LatheGeometry(pts, 64);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <Float speed={1.6} rotationIntensity={0.5} floatIntensity={1.1}>
      <mesh geometry={geometry} position={[2.2, 0.45, 0]} rotation={[0, 0, 0.15]}>
        <meshPhysicalMaterial color="#67e8f9" roughness={0.08} metalness={0.05} transmission={0.6} thickness={1.2} clearcoat={1} clearcoatRoughness={0.05} ior={1.33} emissive="#0e7490" emissiveIntensity={0.25} />
      </mesh>
    </Float>
  );
}

export default function HeroScene({ onReady }: { onReady?: () => void }) {
  return (
    <Canvas
      dpr={[1, 1.6]}
      camera={{ position: [0, 0.6, 4.2], fov: 45 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      onCreated={() => onReady?.()}
      aria-hidden
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 2]} intensity={2.2} color="#e0fbff" />
      <pointLight position={[-3, 1, 2]} intensity={14} color="#2dd4bf" />
      <Water />
      <Droplet />
    </Canvas>
  );
}
