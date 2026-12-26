import * as React from 'react';
import { useReducedMotion } from 'framer-motion';

interface Point3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  pulseOffset: number;
}

interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
  z: number;
  alpha: number;
  radius: number;
  pulseOffset: number;
}

/**
 * Site-wide multi-layered 3D architectural healthcare backdrop:
 * - Volumetric aurora orbs + architectural perspective mesh
 * - Perspective-projected 3D biometric neural lattice canvas with squared-distance culling & visibility pausing
 */
export const AmbientClinicalBackdrop = React.memo(function AmbientClinicalBackdrop() {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || shouldReduceMotion) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;
    let isDark = document.documentElement.classList.contains('dark');

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const lowCoreDevice = (navigator.hardwareConcurrency || 4) <= 2;
    const NODE_COUNT = width < 768 || lowCoreDevice ? 20 : 38;
    const SPREAD_X = 520;
    const SPREAD_Y = 340;
    const SPREAD_Z = 340;
    const LINK_DISTANCE = 195;
    const LINK_DISTANCE_SQ = LINK_DISTANCE * LINK_DISTANCE;
    const FOV = 620;

    const nodes: Point3D[] = Array.from({ length: NODE_COUNT }, (_, idx) => ({
      x: (Math.sin(idx * 1.91) * 0.5 + (Math.random() - 0.5) * 0.5) * SPREAD_X * 2,
      y: (Math.cos(idx * 1.37) * 0.5 + (Math.random() - 0.5) * 0.5) * SPREAD_Y * 2,
      z: (Math.random() - 0.5) * SPREAD_Z * 2,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.18,
      vz: (Math.random() - 0.5) * 0.22,
      radius: 1.8 + (idx % 3) * 0.75,
      pulseOffset: idx * 0.65,
    }));

    function updateCanvasSize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function handlePointerMove(e: PointerEvent) {
      targetMouseX = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      targetMouseY = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    }

    updateCanvasSize();
    window.addEventListener('resize', updateCanvasSize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let time = 0;
    const projected: ProjectedPoint[] = [];

    function renderFrame() {
      if (!ctx) return;
      if (document.visibilityState === 'hidden') {
        animationId = window.requestAnimationFrame(renderFrame);
        return;
      }

      time += 0.0085;
      currentMouseX += (targetMouseX - currentMouseX) * 0.04;
      currentMouseY += (targetMouseY - currentMouseY) * 0.04;

      const primaryRgb = isDark ? '45, 212, 191' : '15, 118, 110';
      const cyanRgb = isDark ? '34, 211, 238' : '8, 145, 178';

      ctx.clearRect(0, 0, width, height);

      const angleY = time * 0.24 + currentMouseX * 0.28;
      const angleX = Math.sin(time * 0.35) * 0.14 - currentMouseY * 0.2;
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);

      projected.length = 0;

      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        n.z += n.vz;

        if (n.x > SPREAD_X || n.x < -SPREAD_X) n.vx *= -1;
        if (n.y > SPREAD_Y || n.y < -SPREAD_Y) n.vy *= -1;
        if (n.z > SPREAD_Z || n.z < -SPREAD_Z) n.vz *= -1;

        const rx = n.x * cosY - n.z * sinY;
        const rz1 = n.z * cosY + n.x * sinY;
        const ry = n.y * cosX - rz1 * sinX;
        const rz = rz1 * cosX + n.y * sinX;

        const zDepth = rz + FOV + 180;
        if (zDepth <= 40) continue;

        const scale = FOV / zDepth;
        const sx = width * 0.5 + rx * scale;
        const sy = height * 0.44 + ry * scale;
        const depthAlpha = Math.max(0.08, Math.min(0.65, 1.15 - zDepth / 1080));

        projected.push({
          sx,
          sy,
          scale,
          z: zDepth,
          alpha: depthAlpha,
          radius: n.radius,
          pulseOffset: n.pulseOffset,
        });
      }

      // Cull non-connected pairs in squared space before calling Math.sqrt
      for (let i = 0; i < projected.length; i++) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j++) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const distSq = dx * dx + dy * dy;
          if (distSq < LINK_DISTANCE_SQ) {
            const dist = Math.sqrt(distSq);
            const strength = 1 - dist / LINK_DISTANCE;
            const lineAlpha = strength * Math.min(a.alpha, b.alpha) * (isDark ? 0.34 : 0.24);
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.strokeStyle = `rgba(${primaryRgb}, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(0.55, strength * 1.15);
            ctx.stroke();

            if ((i + j) % 9 === 0 && dist > 60) {
              const t = (time * 1.25 + i * 0.31) % 1;
              const px = a.sx + (b.sx - a.sx) * t;
              const py = a.sy + (b.sy - a.sy) * t;
              ctx.beginPath();
              ctx.arc(px, py, 1.35 * ((a.scale + b.scale) * 0.5), 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${cyanRgb}, ${(lineAlpha * 2.2).toFixed(3)})`;
              ctx.fill();
            }
          }
        }
      }

      projected.sort((p1, p2) => p2.z - p1.z);
      for (const p of projected) {
        const pulse = 0.8 + 0.25 * Math.sin(time * 2.6 + p.pulseOffset);
        const r = Math.max(1.2, p.radius * p.scale * 1.55 * pulse);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${primaryRgb}, ${(p.alpha * (isDark ? 0.82 : 0.6)).toFixed(3)})`;
        ctx.fill();

        if (p.scale > 0.78) {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${cyanRgb}, ${(p.alpha * (isDark ? 0.16 : 0.1)).toFixed(3)})`;
          ctx.fill();
        }
      }

      animationId = window.requestAnimationFrame(renderFrame);
    }

    animationId = window.requestAnimationFrame(renderFrame);

    return () => {
      themeObserver.disconnect();
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', updateCanvasSize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [shouldReduceMotion]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div
        className="animate-aurora-slow absolute -top-44 -left-36 h-[560px] w-[560px] rounded-full opacity-55 blur-3xl dark:opacity-35"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--primary) 34%, transparent) 0%, transparent 72%)',
        }}
      />
      <div
        className="animate-aurora-reverse absolute top-[18%] -right-40 h-[520px] w-[520px] rounded-full opacity-50 blur-3xl dark:opacity-30"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--clinical-cyan) 30%, transparent) 0%, transparent 72%)',
        }}
      />
      <div
        className="animate-aurora-slow absolute -bottom-52 left-1/3 h-[540px] w-[620px] rounded-full opacity-40 blur-3xl dark:opacity-25"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--clinical-indigo) 24%, transparent) 0%, transparent 74%)',
        }}
      />

      <div
        className="absolute inset-x-0 bottom-0 h-[38vh] opacity-40 dark:opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, color-mix(in srgb, var(--primary) 16%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--primary) 16%, transparent) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          transform: 'perspective(650px) rotateX(62deg) scale(1.4)',
          transformOrigin: 'bottom center',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.75) 5%, transparent 92%)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.75) 5%, transparent 92%)',
        }}
      />

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
});
