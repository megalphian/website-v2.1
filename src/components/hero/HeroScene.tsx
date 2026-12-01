import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid } from "@react-three/drei";
import * as THREE from "three";
import { Robot } from "./Robot";
import { CoverageTrail, DENOISE_STEPS, Predictions } from "./Predictions";
import { PointCloud } from "./PointCloud";
import { ArLabels, Obstacles } from "./ArLabels";
import { SimContext, robotPose, simTime, useSim, type Theme } from "./sim";

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    bg: v("--bg"),
    surface: v("--surface"),
    border: v("--border"),
    fg: v("--fg"),
    muted: v("--muted"),
    accent: v("--accent"),
    accent2: v("--accent-2"),
    dark: !matchMedia("(prefers-color-scheme: light)").matches,
  };
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Slow orbit drift + pointer parallax; frames the scene right of the text on wide screens. */
function CameraRig() {
  const { reduced } = useSim();
  const { camera, size } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(0, 0, 0.3), []);
  const wide = size.width / size.height > 1.15;
  const narrow = size.width < 640;

  // Shift the projection (not the camera) so the scene sits right of the bio
  // on wide screens, and in the top half on phones.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const { width: w, height: h } = size;
    if (wide) cam.setViewOffset(w, h, -w * 0.25, -h * 0.02, w, h);
    else if (narrow) cam.setViewOffset(w, h, 0, h * 0.24, w, h);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [camera, size, wide, narrow]);

  useFrame((s, dt) => {
    const t = s.clock.elapsedTime;
    const dist = narrow ? 23 : 14;
    const drift = reduced ? 0 : Math.sin(t * 0.08) * 0.3;
    const ang = 0.7 + drift + (reduced ? 0 : s.pointer.x * 0.1);
    const height = (narrow ? 14 : 8.5) + (reduced ? 0 : s.pointer.y * 0.6);
    target.set(Math.sin(ang) * dist, height, Math.cos(ang) * dist);
    camera.position.lerp(target, reduced ? 1 : 1 - Math.exp(-dt * 2));
    camera.lookAt(look);
  });
  return null;
}

/** In reduced-motion ("demand") mode, render a handful of frames once mounted / resized. */
function StaticFrames() {
  const { reduced } = useSim();
  const { invalidate, size } = useThree();
  useEffect(() => {
    if (!reduced) return;
    let n = 0;
    let id = 0;
    const tick = () => {
      invalidate();
      if (++n < 20) id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [reduced, invalidate, size]);
  return null;
}

/** Writes live numbers into the telemetry strip without re-rendering React. */
function Telemetry({ el }: { el: React.RefObject<HTMLDivElement | null> }) {
  const { reduced } = useSim();
  const pose = useMemo(
    () => ({ pos: new THREE.Vector3(), tan: new THREE.Vector3() }),
    [],
  );
  const last = useRef(-1);
  useFrame((s) => {
    const t = simTime(s.clock.elapsedTime, reduced);
    if (!el.current || t - last.current < 0.12) return;
    last.current = t;
    const { pos, heading } = robotPose(t, pose.pos, pose.tan);
    const step = reduced
      ? DENOISE_STEPS
      : Math.min(
          DENOISE_STEPS,
          Math.floor(((t % 1.8) / 1.8 / 0.75) * DENOISE_STEPS),
        );
    const deg = ((((heading * 180) / Math.PI) % 360) + 360) % 360;
    el.current.textContent =
      `x ${pos.x.toFixed(2).padStart(5)}  y ${(-pos.z).toFixed(2).padStart(5)}  θ ${deg.toFixed(0).padStart(3)}°` +
      `  ·  denoise ${String(step).padStart(2)}/${DENOISE_STEPS}`;
  });
  return null;
}

function Scene({
  telemetry,
  small,
}: {
  telemetry: React.RefObject<HTMLDivElement | null>;
  small: boolean;
}) {
  const { theme } = useSim();
  return (
    <>
      <fog attach="fog" args={[theme.bg, 18, 40]} />
      <ambientLight intensity={theme.dark ? 0.9 : 1.1} />
      <hemisphereLight
        args={[
          theme.dark ? "#9fd8ff" : "#ffffff",
          theme.bg,
          theme.dark ? 0.6 : 0.8,
        ]}
      />
      <directionalLight
        position={[5, 9, 4]}
        intensity={theme.dark ? 2.2 : 1.8}
      />
      <directionalLight
        position={[-6, 5, -3]}
        intensity={theme.dark ? 0.6 : 0.5}
        color={theme.accent}
      />
      <Grid
        infiniteGrid
        cellSize={0.5}
        sectionSize={2.5}
        cellThickness={0.6}
        sectionThickness={1}
        cellColor={theme.dark ? "#18202a" : "#dde2e8"}
        sectionColor={theme.dark ? "#2a3746" : "#c3ccd6"}
        fadeDistance={34}
        fadeStrength={1.6}
      />
      <CoverageTrail />
      <Obstacles />
      <PointCloud density={small ? 150 : 260} />
      <Predictions />
      <Robot />
      <ArLabels />
      <CameraRig />
      <Telemetry el={telemetry} />
      <StaticFrames />
    </>
  );
}

export default function HeroScene() {
  const wrap = useRef<HTMLDivElement>(null);
  const telemetry = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [supported, setSupported] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    setSupported(hasWebGL());
    setTheme(readTheme());
    setSmall(innerWidth < 640);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const onMotion = () => setReduced(motion.matches);
    const onScheme = () => setTheme(readTheme());
    onMotion();
    motion.addEventListener("change", onMotion);
    scheme.addEventListener("change", onScheme);

    // Pause rendering when the hero is off-screen or the tab is hidden.
    let onScreen = true;
    const update = () =>
      setActive(onScreen && document.visibilityState === "visible");
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      update();
    });
    if (wrap.current) io.observe(wrap.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      motion.removeEventListener("change", onMotion);
      scheme.removeEventListener("change", onScheme);
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <div ref={wrap} className="absolute inset-0" aria-hidden="true">
      {supported && theme && (
        <div
          className="absolute inset-0 transition-opacity duration-1000"
          style={{ opacity: ready ? 1 : 0 }}
        >
          <SimContext.Provider value={{ reduced, theme }}>
            <Canvas
              key={theme.dark ? "dark" : "light"}
              dpr={[1, 1.75]}
              frameloop={reduced ? "demand" : active ? "always" : "never"}
              camera={{ fov: 38, position: [8, 7.2, 9], near: 0.1, far: 80 }}
              gl={{
                antialias: true,
                alpha: true,
                powerPreference: "high-performance",
              }}
              onCreated={() => requestAnimationFrame(() => setReady(true))}
            >
              <Scene telemetry={telemetry} small={small} />
            </Canvas>
          </SimContext.Provider>
        </div>
      )}
      <div
        ref={telemetry}
        className="pointer-events-none absolute right-4 bottom-4 hidden font-mono text-[11px] whitespace-pre text-muted/80 sm:block"
      />
    </div>
  );
}
