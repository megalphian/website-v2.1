import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  LIDAR_RANGE,
  OBSTACLES,
  mulberry32,
  robotPose,
  simTime,
  useSim,
} from "./sim";

const HIDDEN_Y = -100;

/** Sample points on the visible surfaces of every obstacle. */
function samplePoints(perObstacle: number) {
  const rand = mulberry32(3);
  const pts: number[] = [];
  for (const o of OBSTACLES) {
    const [w, h, d] = o.size;
    for (let i = 0; i < perObstacle; i++) {
      const y = Math.pow(rand(), 0.8) * h;
      if (o.kind === "cyl") {
        const a = rand() * Math.PI * 2;
        pts.push(o.x + Math.cos(a) * (w / 2), y, o.z + Math.sin(a) * (w / 2));
      } else {
        // pick a side face, weighted by its width
        const side = rand() * 2 * (w + d);
        const u = rand() - 0.5;
        if (side < w) pts.push(o.x + u * w, y, o.z + d / 2);
        else if (side < 2 * w) pts.push(o.x + u * w, y, o.z - d / 2);
        else if (side < 2 * w + d) pts.push(o.x + w / 2, y, o.z + u * d);
        else pts.push(o.x - w / 2, y, o.z + u * d);
      }
    }
  }
  return new Float32Array(pts);
}

/**
 * Lidar point cloud: obstacle surface points appear once they fall inside the
 * robot's sensor range, flash in the accent colour, then cool down.
 */
export function PointCloud({ density = 260 }: { density?: number }) {
  const { reduced, theme } = useSim();
  const ref = useRef<THREE.Points>(null);

  const data = useMemo(() => {
    const target = samplePoints(density);
    const count = target.length / 3;
    const pos = new Float32Array(target.length);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = target[i * 3];
      pos[i * 3 + 1] = HIDDEN_Y;
      pos[i * 3 + 2] = target[i * 3 + 2];
    }
    return {
      target,
      count,
      pos,
      col: new Float32Array(target.length),
      seen: new Float32Array(count).fill(-1e9),
      revealed: new Uint8Array(count),
      backfilled: false,
    };
  }, [density]);

  const colors = useMemo(
    () => ({
      hot: new THREE.Color(theme.accent),
      cold: new THREE.Color(theme.dark ? "#3a4a5a" : "#8b99a8"),
      tmp: new THREE.Color(),
    }),
    [theme],
  );
  const pose = useMemo(
    () => ({ pos: new THREE.Vector3(), tan: new THREE.Vector3() }),
    [],
  );

  const scan = (t: number) => {
    const { pos } = robotPose(t, pose.pos, pose.tan);
    const r2 = LIDAR_RANGE * LIDAR_RANGE;
    for (let i = 0; i < data.count; i++) {
      const dx = data.target[i * 3] - pos.x;
      const dz = data.target[i * 3 + 2] - pos.z;
      if (dx * dx + dz * dz < r2) {
        data.seen[i] = t;
        if (!data.revealed[i]) {
          data.revealed[i] = 1;
          data.pos[i * 3 + 1] = data.target[i * 3 + 1];
        }
      }
    }
  };

  useFrame((s) => {
    const t = simTime(s.clock.elapsedTime, reduced);
    // On first frame, replay the last few seconds so the cloud isn't empty.
    if (!data.backfilled) {
      data.backfilled = true;
      for (let k = 12; k > 0; k--) scan(t - k * 0.5);
    }
    scan(t);

    for (let i = 0; i < data.count; i++) {
      const heat = Math.exp(-(t - data.seen[i]) / 1.2);
      colors.tmp.copy(colors.cold).lerp(colors.hot, heat);
      data.col[i * 3] = colors.tmp.r;
      data.col[i * 3 + 1] = colors.tmp.g;
      data.col[i * 3 + 2] = colors.tmp.b;
    }
    const geo = ref.current?.geometry;
    if (geo) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.col, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.045}
        vertexColors
        sizeAttenuation
        toneMapped={false}
      />
    </points>
  );
}
