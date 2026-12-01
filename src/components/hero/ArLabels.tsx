import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges, Html } from "@react-three/drei";
import * as THREE from "three";
import {
  LIDAR_RANGE,
  OBSTACLES,
  robotPose,
  simTime,
  useSim,
  type Obstacle,
} from "./sim";

const VISIBLE_FOR = 4.5; // seconds a detection stays on screen after last seen

/** Ghostly obstacle volumes: faint until the robot "perceives" them. */
export function Obstacles() {
  const { theme } = useSim();
  return (
    <group>
      {OBSTACLES.map((o) => (
        <mesh key={o.id} position={[o.x, o.size[1] / 2, o.z]}>
          {o.kind === "box" ? (
            <boxGeometry args={o.size} />
          ) : (
            <cylinderGeometry
              args={[o.size[0] / 2, o.size[0] / 2, o.size[1], 24]}
            />
          )}
          <meshStandardMaterial
            color={theme.dark ? "#2a3644" : "#eef1f5"}
            transparent
            opacity={0.92}
            metalness={0.15}
            roughness={0.75}
          />
          <Edges color={theme.dark ? "#4a5a6c" : "#aab5c1"} />
        </mesh>
      ))}
    </group>
  );
}

function Detection({ o }: { o: Obstacle }) {
  const { reduced, theme } = useSim();
  const box = useRef<THREE.LineSegments>(null);
  const tag = useRef<HTMLDivElement>(null);
  const confEl = useRef<HTMLSpanElement>(null);
  const last = useRef({ seen: -1e9, text: 0 });
  const pose = useMemo(
    () => ({ pos: new THREE.Vector3(), tan: new THREE.Vector3() }),
    [],
  );

  const pad = 0.12;
  const edges = useMemo(() => {
    const [w, h, d] = o.size;
    return new THREE.EdgesGeometry(
      new THREE.BoxGeometry(w + pad, h + pad, d + pad),
    );
  }, [o]);

  useFrame((s) => {
    const t = simTime(s.clock.elapsedTime, reduced);
    const { pos } = robotPose(t, pose.pos, pose.tan);
    const dist = Math.hypot(pos.x - o.x, pos.z - o.z);
    if (dist < LIDAR_RANGE + Math.max(o.size[0], o.size[2]) / 2)
      last.current.seen = t;
    if (reduced && last.current.seen < 0) last.current.seen = t - 1;

    const age = t - last.current.seen;
    const vis = age < VISIBLE_FOR ? Math.min(1, (VISIBLE_FOR - age) / 0.6) : 0;
    const mat = box.current?.material as THREE.LineBasicMaterial | undefined;
    if (mat) mat.opacity = vis * 0.9;
    if (tag.current) {
      tag.current.style.opacity = String(vis);
      tag.current.style.transform = `translateY(${(1 - vis) * 6}px)`;
    }
    // Confidence jitters a little while the object is in view.
    if (confEl.current && t - last.current.text > 0.3) {
      last.current.text = t;
      const c = Math.min(
        0.99,
        o.conf + (Math.sin(t * 3.1 + o.x) * 0.02 - 0.01),
      );
      confEl.current.textContent = c.toFixed(2);
    }
  });

  return (
    <group position={[o.x, o.size[1] / 2, o.z]}>
      <lineSegments ref={box} geometry={edges}>
        <lineBasicMaterial
          color={theme.accent2}
          transparent
          opacity={0}
          toneMapped={false}
        />
      </lineSegments>
      <Html
        position={[0, o.size[1] / 2 + 0.32, 0]}
        center
        zIndexRange={[5, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div ref={tag} className="ar-tag" style={{ opacity: 0 }}>
          <span className="ar-tag__label">{o.label}</span>
          <span ref={confEl} className="ar-tag__conf">
            {o.conf.toFixed(2)}
          </span>
        </div>
      </Html>
    </group>
  );
}

/** AR-style bounding boxes + class/confidence tags for detected obstacles. */
export function ArLabels() {
  return (
    <group>
      {OBSTACLES.map((o) => (
        <Detection key={o.id} o={o} />
      ))}
    </group>
  );
}
