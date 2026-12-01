import * as THREE from "three";
import { createContext, useContext } from "react";

/**
 * Deterministic "simulation" shared by every hero component.
 * Everything is a pure function of time, so components never need to share
 * mutable state and a reduced-motion render can just freeze time.
 */

export type Obstacle = {
  id: string;
  kind: "box" | "cyl";
  /** centre on the floor (x, z) */
  x: number;
  z: number;
  /** width (x), height (y), depth (z); for cylinders width = diameter */
  size: [number, number, number];
  label: string;
  conf: number;
};

export const OBSTACLES: Obstacle[] = [
  {
    id: "shelf",
    kind: "box",
    x: -3.1,
    z: -1.7,
    size: [1.8, 1.2, 0.7],
    label: "shelf",
    conf: 0.96,
  },
  {
    id: "pillar",
    kind: "cyl",
    x: 2.0,
    z: -2.6,
    size: [0.8, 1.9, 0.8],
    label: "pillar",
    conf: 0.93,
  },
  {
    id: "person",
    kind: "cyl",
    x: 3.0,
    z: 1.3,
    size: [0.45, 1.7, 0.45],
    label: "person",
    conf: 0.89,
  },
  {
    id: "cart",
    kind: "box",
    x: -2.0,
    z: 2.3,
    size: [1.1, 0.75, 0.75],
    label: "cart",
    conf: 0.91,
  },
  {
    id: "crate",
    kind: "box",
    x: 0.3,
    z: 0.2,
    size: [0.9, 0.6, 0.9],
    label: "crate",
    conf: 0.94,
  },
];

/** Closed exploration/coverage loop weaving between the obstacles (x, z). */
const WAYPOINTS: [number, number][] = [
  [-4.4, 0.2],
  [-4.0, -3.3],
  [-0.6, -3.5],
  [0.2, -1.5],
  [3.7, -1.1],
  [4.3, 2.7],
  [1.6, 3.0],
  [1.3, 1.5],
  [-0.4, 3.7],
  [-3.7, 3.7],
];

export const PATH = new THREE.CatmullRomCurve3(
  WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  "centripetal",
);
PATH.arcLengthDivisions = 800;
export const PATH_LENGTH = PATH.getLength();

export const ROBOT_SPEED = 0.85; // units / s
export const LIDAR_RANGE = 3.0;
export const STATIC_TIME = 11; // the frozen moment used for reduced motion

const wrap = (u: number) => ((u % 1) + 1) % 1;

/** Normalised path parameter for a given time. */
export const pathU = (t: number) => wrap((t * ROBOT_SPEED) / PATH_LENGTH);

/** Point on the path `ahead` world-units in front of time t (negative = behind). */
export function pointAhead(
  t: number,
  ahead: number,
  target = new THREE.Vector3(),
) {
  return PATH.getPointAt(wrap(pathU(t) + ahead / PATH_LENGTH), target);
}

export function robotPose(
  t: number,
  pos = new THREE.Vector3(),
  tan = new THREE.Vector3(),
) {
  const u = pathU(t);
  PATH.getPointAt(u, pos);
  PATH.getTangentAt(u, tan);
  const heading = Math.atan2(-tan.z, tan.x);
  return { pos, tan, heading, distance: t * ROBOT_SPEED };
}

export type Theme = {
  bg: string;
  surface: string;
  border: string;
  fg: string;
  muted: string;
  accent: string;
  accent2: string;
  dark: boolean;
};

export const SimContext = createContext<{ reduced: boolean; theme: Theme }>({
  reduced: false,
  theme: {
    bg: "#07090c",
    surface: "#0e1217",
    border: "#1c232c",
    fg: "#e7ecf2",
    muted: "#8a97a6",
    accent: "#3ee6d0",
    accent2: "#ffb547",
    dark: true,
  },
});

export const useSim = () => useContext(SimContext);

/** Elapsed sim time, frozen when reduced motion is requested. */
export const simTime = (elapsed: number, reduced: boolean) =>
  reduced ? STATIC_TIME : elapsed + 2.5;

/** Small seeded PRNG so the scene looks the same on every load. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
