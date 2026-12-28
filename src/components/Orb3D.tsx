import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FC, PointerEvent } from "react";
import type { AgentVisualState } from "../lib/types";

interface Orb3DProps {
  state: AgentVisualState;
  compact?: boolean;
  label: string;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  phase: number;
}

const PALETTES: Record<
  AgentVisualState,
  { core: string; rim: string; glow: string; speed: number; wave: number }
> = {
  idle: {
    core: "#38bdf8",
    rim: "#818cf8",
    glow: "rgba(56, 189, 248, 0.34)",
    speed: 0.008,
    wave: 0.05,
  },
  listening: {
    core: "#2dd4bf",
    rim: "#38bdf8",
    glow: "rgba(45, 212, 191, 0.5)",
    speed: 0.022,
    wave: 0.16,
  },
  thinking: {
    core: "#a78bfa",
    rim: "#f472b6",
    glow: "rgba(167, 139, 250, 0.48)",
    speed: 0.032,
    wave: 0.11,
  },
  confirming: {
    core: "#fbbf24",
    rim: "#fb923c",
    glow: "rgba(251, 191, 36, 0.42)",
    speed: 0.014,
    wave: 0.07,
  },
  blocked: {
    core: "#fb7185",
    rim: "#ef4444",
    glow: "rgba(244, 63, 94, 0.48)",
    speed: 0.005,
    wave: 0.03,
  },
  stopped: {
    core: "#94a3b8",
    rim: "#64748b",
    glow: "rgba(148, 163, 184, 0.2)",
    speed: 0,
    wave: 0,
  },
};

function createFibonacciSphere(count: number): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      phase: i * 0.35,
    });
  }
  return pts;
}

const SPHERE_POINTS = createFibonacciSphere(150);

export const Orb3D: FC<Orb3DProps> = ({ state, compact = false, label }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const stateRef = useRef<AgentVisualState>(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animId = 0;
    let rotY = 0;
    let rotX = 0.28;
    let time = 0;

    const sizePx = compact ? 104 : 210;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = sizePx * dpr;
    canvas.height = sizePx * dpr;
    canvas.style.width = `${sizePx}px`;
    canvas.style.height = `${sizePx}px`;

    const drawFrame = () => {
      const palette = PALETTES[stateRef.current];
      const w = sizePx;
      const h = sizePx;
      const cx = w / 2;
      const cy = h / 2;
      const baseR = w * 0.33;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Ambient holographic core glow.
      const radial = ctx.createRadialGradient(cx, cy, baseR * 0.12, cx, cy, baseR * 1.4);
      radial.addColorStop(0, palette.glow);
      radial.addColorStop(0.55, "rgba(56, 189, 248, 0.08)");
      radial.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, w, h);

      if (!prefersReduced) {
        rotY += palette.speed;
        rotX = 0.28 + Math.sin(time * 0.5) * 0.14;
        time += 0.04;
      }

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected: Array<{ sx: number; sy: number; sz: number; alpha: number; r: number }> = [];

      for (const p of SPHERE_POINTS) {
        const pulse = 1 + Math.sin(time * 2.2 + p.phase) * palette.wave;
        const px = p.x * pulse;
        const py = p.y * pulse;
        const pz = p.z * pulse;

        // Rotate Y then X.
        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const perspective = 2.6 / (2.6 - z2);
        const sx = cx + x1 * baseR * perspective;
        const sy = cy + y2 * baseR * perspective;
        const alpha = Math.max(0.18, Math.min(1, (z2 + 1.15) * 0.48));
        const dotR = Math.max(1.1, (compact ? 1.5 : 2.2) * perspective);
        projected.push({ sx, sy, sz: z2, alpha, r: dotR });
      }

      projected.sort((a, b) => a.sz - b.sz);

      for (const pt of projected) {
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.r, 0, Math.PI * 2);
        ctx.fillStyle = pt.sz > 0 ? palette.core : palette.rim;
        ctx.globalAlpha = pt.alpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.restore();

      if (!prefersReduced) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [compact]);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 18).toFixed(2)),
      ry: Number((nx * 18).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const stageStyle = {
    "--orb-rx": `${tilt.rx}deg`,
    "--orb-ry": `${tilt.ry}deg`,
  } as CSSProperties;

  return (
    <div
      className={`orb3d-stage ${compact ? "orb3d-compact" : "orb3d-hero"} orb3d-state-${state}`}
      style={stageStyle}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      aria-label={label}
      role="img"
    >
      <div className="orb3d-gyro">
        <div className="orb3d-ring orb3d-ring-outer" aria-hidden="true" />
        <div className="orb3d-ring orb3d-ring-inner" aria-hidden="true" />
        <canvas ref={canvasRef} className="orb3d-canvas" />
      </div>
      <div className="orb3d-status-pill">
        <span className="orb3d-dot" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
};
