'use client';

import { useEffect, useRef, useState } from 'react';

const GRID_STEP = 22;
const BASE_RADIUS = 1.05;
const WELL_RADIUS = 190;
const WELL_RADIUS_SQ = WELL_RADIUS * WELL_RADIUS;
const TWO_PI = Math.PI * 2;
const BASE_DOT_FILL = 'rgba(9, 9, 11, 0.14)';

/**
 * Full-viewport ambient backdrop (`fixed inset-0`) so there is never a mid-page
 * cutoff seam behind sections. Static CSS daylight aura + grid on touch/reduced-motion,
 * upgraded on desktop pointers to a batched, frame-rate independent weighted dot canvas.
 */
export function HeroAura() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const [interactive, setInteractive] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateMode = () => {
      setInteractive(finePointer.matches && !reducedMotion.matches);
    };

    updateMode();
    finePointer.addEventListener('change', updateMode);
    reducedMotion.addEventListener('change', updateMode);
    return () => {
      finePointer.removeEventListener('change', updateMode);
      reducedMotion.removeEventListener('change', updateMode);
    };
  }, []);

  useEffect(() => {
    if (!interactive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = 0;

    // Frame-rate independent lagged pointer state for weighted inertia
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let targetWeight = 0;
    let weight = 0;
    let initializedCursor = false;

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / GRID_STEP) + 2;
      const rows = Math.ceil(height / GRID_STEP) + 2;
      const offsetX = (width % GRID_STEP) / 2;
      const scrollPhaseY = ((window.scrollY % GRID_STEP) + GRID_STEP) % GRID_STEP;

      const hasWell = weight > 0.005;
      const wellMinX = curX - WELL_RADIUS;
      const wellMaxX = curX + WELL_RADIUS;
      const wellMinY = curY - WELL_RADIUS;
      const wellMaxY = curY + WELL_RADIUS;

      // Batch all undisturbed background dots into a single GPU path + fill call
      ctx.fillStyle = BASE_DOT_FILL;
      ctx.beginPath();
      const activeDots: Array<{ ox: number; oy: number; dx: number; dy: number; distSq: number }> = [];

      for (let r = -1; r < rows; r++) {
        const oy = r * GRID_STEP - scrollPhaseY;
        if (oy < -GRID_STEP || oy > height + GRID_STEP) continue;
        const inWellY = hasWell && oy >= wellMinY && oy <= wellMaxY;

        for (let c = 0; c < cols; c++) {
          const ox = offsetX + c * GRID_STEP;
          if (inWellY && ox >= wellMinX && ox <= wellMaxX) {
            const dx = curX - ox;
            const dy = curY - oy;
            const distSq = dx * dx + dy * dy;
            if (distSq < WELL_RADIUS_SQ && distSq > 0.0001) {
              activeDots.push({ ox, oy, dx, dy, distSq });
              continue;
            }
          }
          ctx.moveTo(ox + BASE_RADIUS, oy);
          ctx.arc(ox, oy, BASE_RADIUS, 0, TWO_PI);
        }
      }
      ctx.fill();

      // Render only the ~250 dots inside the cursor gravity well individually
      if (activeDots.length > 0) {
        for (let i = 0; i < activeDots.length; i++) {
          const item = activeDots[i];
          const d = Math.sqrt(item.distSq);
          const norm = 1 - d / WELL_RADIUS;
          const influence = norm * norm * weight;
          const pull = influence * 7.5;
          const drawX = item.ox + (item.dx / d) * pull;
          const drawY = item.oy + (item.dy / d) * pull;
          const radius = BASE_RADIUS + influence * 1.45;
          const dotAlpha = 0.14 + influence * 0.48;

          const emeraldBias = Math.min(1, Math.max(0, item.ox / Math.max(1, width)));
          const targetR = 30 - emeraldBias * 14;
          const targetG = 58 + emeraldBias * 42;
          const targetB = 95 - emeraldBias * 10;
          const red = Math.round(9 + (targetR - 9) * influence);
          const green = Math.round(9 + (targetG - 9) * influence);
          const blue = Math.round(11 + (targetB - 11) * influence);

          ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${dotAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, radius, 0, TWO_PI);
          ctx.fill();
        }
      }

      if (spotlightRef.current) {
        spotlightRef.current.style.opacity = (weight * 0.95).toFixed(3);
        spotlightRef.current.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (document.visibilityState === 'hidden') return;

      const dt = lastTime ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) : 1 / 60;
      lastTime = now;

      // Exponential smoothing tuned to ~0.09 per 60Hz frame, consistent across 60/120/144Hz
      const posFactor = 1 - Math.exp(-5.7 * dt);
      const weightFactor = 1 - Math.exp(-5.3 * dt);

      curX += (targetX - curX) * posFactor;
      curY += (targetY - curY) * posFactor;
      weight += (targetWeight - weight) * weightFactor;

      const settled =
        Math.abs(targetX - curX) < 0.15 &&
        Math.abs(targetY - curY) < 0.15 &&
        Math.abs(targetWeight - weight) < 0.004;

      if (settled) {
        curX = targetX;
        curY = targetY;
        weight = targetWeight;
        lastTime = 0;
      }

      draw();

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId && document.visibilityState !== 'hidden') {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!initializedCursor) {
        curX = targetX;
        curY = targetY;
        initializedCursor = true;
      }
      targetWeight = 1;
      scheduleTick();
    };

    const onPointerLeave = () => {
      targetWeight = 0;
      scheduleTick();
    };

    const onScroll = () => {
      scheduleTick();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTime = 0;
      } else {
        draw();
      }
    };

    const docEl = document.documentElement;
    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    docEl.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', onPointerLeave);
      docEl.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="cp-hero-aura absolute -inset-6 will-change-transform" />
      {interactive ? (
        <>
          <div
            ref={spotlightRef}
            style={{
              left: 0,
              top: 0,
              opacity: 0,
              background:
                'radial-gradient(circle, rgba(30, 58, 95, 0.14) 0%, rgba(4, 120, 87, 0.08) 40%, transparent 72%)',
            }}
            className="absolute w-[440px] h-[440px] rounded-full will-change-transform"
          />
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        </>
      ) : (
        <div className="cp-hero-grid absolute inset-0" />
      )}
    </div>
  );
}
