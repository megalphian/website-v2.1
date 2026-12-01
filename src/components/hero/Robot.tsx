import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { LIDAR_RANGE, robotPose, simTime, useSim } from "./sim";

const WHEEL_R = 0.14;
const WHEELS: [number, number][] = [
  [0.28, 0.37],
  [0.28, -0.37],
  [-0.28, 0.37],
  [-0.28, -0.37],
];

/** Low-poly differential-drive robot with a spinning lidar and scan ring. */
export function Robot() {
  const { reduced, theme } = useSim();
  const root = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Mesh | null)[]>([]);
  const lidar = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const pos = useRef(new THREE.Vector3()).current;
  const tan = useRef(new THREE.Vector3()).current;

  useFrame((state) => {
    const t = simTime(state.clock.elapsedTime, reduced);
    const pose = robotPose(t, pos, tan);
    if (root.current) {
      root.current.position.copy(pose.pos);
      root.current.rotation.y = pose.heading;
    }
    const spin = -pose.distance / WHEEL_R;
    wheels.current.forEach((w) => w && (w.rotation.y = spin));
    if (lidar.current) lidar.current.rotation.y = t * 6;

    // Expanding lidar ring, one sweep every 1.4 s
    const p = (t % 1.4) / 1.4;
    if (ring.current && ringMat.current) {
      const s = 0.3 + p * LIDAR_RANGE;
      ring.current.scale.set(s, s, s);
      ringMat.current.opacity = (1 - p) * 0.55;
    }
  });

  const body = theme.dark ? "#1b232c" : "#d9dfe6";
  const trim = theme.dark ? "#2b3540" : "#aeb8c3";

  return (
    <group ref={root}>
      <RoundedBox args={[0.9, 0.3, 0.66]} radius={0.08} position={[0, 0.27, 0]}>
        <meshStandardMaterial color={body} metalness={0.35} roughness={0.45} />
      </RoundedBox>
      {/* front light strip */}
      <mesh position={[0.451, 0.29, 0]}>
        <boxGeometry args={[0.01, 0.05, 0.42]} />
        <meshBasicMaterial color={theme.accent} toneMapped={false} />
      </mesh>
      {/* deck */}
      <mesh position={[-0.05, 0.43, 0]}>
        <boxGeometry args={[0.5, 0.03, 0.46]} />
        <meshStandardMaterial color={trim} metalness={0.4} roughness={0.5} />
      </mesh>
      {/* lidar puck */}
      <group ref={lidar} position={[0.12, 0.5, 0]}>
        <mesh>
          <cylinderGeometry args={[0.11, 0.12, 0.1, 20]} />
          <meshStandardMaterial color={trim} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0.08, 0.01, 0]}>
          <boxGeometry args={[0.06, 0.03, 0.05]} />
          <meshBasicMaterial color={theme.accent} toneMapped={false} />
        </mesh>
      </group>
      {/* wheels: outer group lays the cylinder on its side, inner mesh spins */}
      {WHEELS.map(([x, z], i) => (
        <group
          key={i}
          position={[x, WHEEL_R, z]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <mesh ref={(m) => void (wheels.current[i] = m)}>
            <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.08, 14]} />
            <meshStandardMaterial
              color={theme.dark ? "#0b0e12" : "#39424c"}
              roughness={0.9}
              flatShading
            />
          </mesh>
        </group>
      ))}
      {/* scan ring on the floor */}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.97, 1, 64]} />
        <meshBasicMaterial
          ref={ringMat}
          color={theme.accent}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
