import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import type { Line2 } from "three-stdlib";
import { mulberry32, pointAhead, simTime, useSim } from "./sim";

const N_SAMPLES = 9;
const N_POINTS = 36;
const HORIZON = 3.6; // world units ahead
const CYCLE = 1.8; // seconds per "denoising" round
export const DENOISE_STEPS = 50;

/** Per-sample noise params for one cycle: a few low-frequency sine modes. */
function drawNoise(rand: () => number) {
  return Array.from({ length: N_SAMPLES }, () =>
    Array.from({ length: 3 }, (_, k) => ({
      amp: (rand() - 0.5) * (1.6 / (k + 1)),
      freq: (k + 1) * Math.PI * (0.6 + rand() * 0.5),
      phase: rand() * Math.PI * 2,
    })),
  );
}

/**
 * Diffusion-policy style trajectory predictions: each cycle draws a fan of
 * noisy future paths that "denoise" toward plausible plans. Sample 0 is the
 * chosen plan and converges onto the robot's true future path.
 */
export function Predictions() {
  const { reduced, theme } = useSim();
  const lines = useRef<(Line2 | null)[]>([]);
  const state = useRef({ cycle: -1, noise: drawNoise(mulberry32(7)) });
  const rand = useMemo(() => mulberry32(42), []);

  const tmp = useMemo(
    () => ({
      n: new THREE.Vector3(),
      mean: Array.from({ length: N_POINTS }, () => new THREE.Vector3()),
      buf: new Float32Array(N_POINTS * 3),
    }),
    [],
  );
  const init = useMemo(
    () =>
      Array.from(
        { length: N_POINTS },
        (_, i) => [i * 0.1, 0, 0] as [number, number, number],
      ),
    [],
  );

  useFrame((s) => {
    const t = simTime(s.clock.elapsedTime, reduced);
    const cycle = Math.floor(t / CYCLE);
    const progress = reduced ? 0.8 : (t % CYCLE) / CYCLE;
    if (cycle !== state.current.cycle) {
      state.current.cycle = cycle;
      state.current.noise = drawNoise(rand);
    }

    // Mean future path sampled along the true route.
    for (let i = 0; i < N_POINTS; i++) {
      pointAhead(t, (i / (N_POINTS - 1)) * HORIZON, tmp.mean[i]);
    }

    // Denoising schedule: large noise early in the cycle, settling later.
    const settle = Math.min(1, progress / 0.75);
    const noiseScale = Math.pow(1 - settle, 2);

    lines.current.forEach((line, k) => {
      if (!line) return;
      const modes = state.current.noise[k];
      const residual = k === 0 ? 0 : 0.18 + 0.05 * (k % 3);
      for (let i = 0; i < N_POINTS; i++) {
        const s01 = i / (N_POINTS - 1);
        const a = tmp.mean[i];
        const b = tmp.mean[Math.min(i + 1, N_POINTS - 1)];
        const c = tmp.mean[Math.max(i - 1, 0)];
        tmp.n.subVectors(b, c).set(-tmp.n.z, 0, tmp.n.x).normalize();
        let off = 0;
        for (const m of modes) off += m.amp * Math.sin(m.freq * s01 + m.phase);
        const env = Math.pow(s01, 1.2);
        const d = env * off * (noiseScale * 1.1 + residual);
        tmp.buf[i * 3] = a.x + tmp.n.x * d;
        tmp.buf[i * 3 + 1] = 0.04 + k * 0.002;
        tmp.buf[i * 3 + 2] = a.z + tmp.n.z * d;
      }
      line.geometry.setPositions(tmp.buf);
      const fade = Math.min(1, progress * 6) * Math.min(1, (1 - progress) * 5);
      line.material.opacity = (k === 0 ? 0.25 + 0.75 * settle : 0.32) * fade;
    });
  });

  return (
    <group>
      {Array.from({ length: N_SAMPLES }, (_, k) => (
        <Line
          key={k}
          ref={(l) => void (lines.current[k] = l as Line2 | null)}
          points={init}
          color={k === 0 ? theme.accent : theme.muted}
          lineWidth={k === 0 ? 3 : 1.25}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      ))}
    </group>
  );
}

/** Swept-area trail behind the robot: the "covered" region. */
export function CoverageTrail() {
  const { reduced, theme } = useSim();
  const line = useRef<Line2>(null);
  const N = 120;
  const buf = useMemo(() => new Float32Array(N * 3), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const init = useMemo(
    () =>
      Array.from(
        { length: N },
        (_, i) => [i * 0.05, 0, 0] as [number, number, number],
      ),
    [],
  );

  useFrame((s) => {
    const t = simTime(s.clock.elapsedTime, reduced);
    for (let i = 0; i < N; i++) {
      pointAhead(t, -((N - 1 - i) / (N - 1)) * 9, p);
      buf[i * 3] = p.x;
      buf[i * 3 + 1] = 0.012;
      buf[i * 3 + 2] = p.z;
    }
    line.current?.geometry.setPositions(buf);
  });

  return (
    <Line
      ref={line}
      points={init}
      color={theme.accent}
      lineWidth={0.55}
      worldUnits
      transparent
      opacity={0.07}
      depthWrite={false}
    />
  );
}
