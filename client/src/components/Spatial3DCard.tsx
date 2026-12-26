import * as React from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { cn } from '@/lib/utils';

interface Spatial3DCardProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
  glareOpacity?: number;
}

/**
 * Interactive hardware-accelerated 3D perspective card with cursor-tracked specular sheen.
 * Caches bounding rect on pointerenter to eliminate layout reflows during pointermove.
 */
export function Spatial3DCard({
  children,
  className,
  maxTiltDeg = 7,
  glareOpacity = 0.14,
}: Spatial3DCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const rectRef = React.useRef<DOMRect | null>(null);

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const mouseXPct = useMotionValue(50);
  const mouseYPct = useMotionValue(50);
  const glareStrength = useMotionValue(0);

  const springConfig = { stiffness: 260, damping: 24, mass: 0.6 };
  const rotateX = useSpring(rotateXRaw, springConfig);
  const rotateY = useSpring(rotateYRaw, springConfig);
  const glareSpring = useSpring(glareStrength, { stiffness: 200, damping: 26 });

  const glareBg = useMotionTemplate`radial-gradient(420px circle at ${mouseXPct}% ${mouseYPct}%, color-mix(in srgb, var(--primary) 28%, white) 0%, transparent 72%)`;

  function handlePointerEnter(e: React.PointerEvent<HTMLDivElement>) {
    if (shouldReduceMotion || e.pointerType === 'touch') return;
    rectRef.current = cardRef.current?.getBoundingClientRect() ?? null;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (shouldReduceMotion || e.pointerType === 'touch') return;
    const rect = rectRef.current ?? cardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    rectRef.current = rect;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    rotateXRaw.set((0.5 - py) * 2 * maxTiltDeg);
    rotateYRaw.set((px - 0.5) * 2 * maxTiltDeg);
    mouseXPct.set(px * 100);
    mouseYPct.set(py * 100);
    glareStrength.set(glareOpacity);
  }

  function handlePointerLeave() {
    rectRef.current = null;
    rotateXRaw.set(0);
    rotateYRaw.set(0);
    glareStrength.set(0);
  }

  return (
    <div className="spatial-stage h-full">
      <motion.div
        ref={cardRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          shouldReduceMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        className={cn('relative h-full will-change-transform', className)}
      >
        {children}

        {!shouldReduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{
              background: glareBg,
              opacity: glareSpring,
            }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light dark:mix-blend-screen"
          />
        )}
      </motion.div>
    </div>
  );
}
