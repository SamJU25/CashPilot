'use client';

import Link from 'next/link';
import { memo, type MouseEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronDown } from 'lucide-react';
import { BrandMark } from '@/components/ui/brand-mark';
import { HeroAura } from '@/components/landing/hero-aura';
import { useTabIndicator } from '@/lib/use-tab-indicator';
import { cn } from '@/lib/utils';

type LandingSectionId = 'how-it-works' | 'pricing' | 'faq';

const LANDING_NAV_ITEMS: { id: LandingSectionId; label: string }[] = [
  { id: 'how-it-works', label: 'Features' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'faq', label: 'FAQ' },
];

// 13-week realistic balances ($): profitable business with a Week 6 Payroll+VAT crunch
const BASELINE_POINTS = [
  30000, 27400, 24100, 19800, 14600, -4200, 2100, 6800, 11400, 9200, 13800, 17900, 21400,
];
const RESCUED_POINTS = [
  30000, 27400, 24100, 33800, 28600, 9800, 16100, 20800, 25400, 23200, 27800, 31900, 35400,
];

const WEEK_LABELS = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12', 'W13'];

const FAQ_ITEMS = [
  {
    q: 'Do I need to share my bank login or password?',
    a: 'No. You upload a bank CSV or PDF statement yourself. CashPilot never asks for bank credentials and cannot move money.',
  },
  {
    q: 'What kind of PDF bank statements work?',
    a: 'CSVs and regular PDFs exported from online banking work well. Scanned paper photos are not supported yet. If any running balance looks off, CashPilot flags the import so you can review it before updating your forecast.',
  },
  {
    q: 'What is the difference between Free and Pro ($9/mo)?',
    a: 'Free includes statement imports, 4 to 26-week forecasts, bills and invoices, the loan rate check, and quick built-in answers. Pro ($9/mo) includes the full AI assistant (~550 questions/mo via 3M monthly tokens), plus $3 pay-as-you-go +2M token packs that never expire. You can also stay on Free and connect your own OpenRouter, OpenAI, Gemini, DeepSeek, Z.ai, or Groq key.',
  },
  {
    q: 'Does the AI guess or estimate my numbers?',
    a: 'No. Every balance, forecast, and loan APR is calculated by CashPilot directly from your imported data. The AI only explains those verified numbers and waits for your click before saving any new bill or invoice.',
  },
  {
    q: 'Can I test CashPilot before uploading real statements?',
    a: 'Yes. Every new workspace includes a one-click sample business you can explore and clear anytime, and you can export your transactions to CSV whenever you want.',
  },
];

const CHART_W = 360;
const CHART_H = 160;
const PAD_X = 62;
const PAD_RIGHT = 14;
const PAD_TOP = 18;
const PAD_BOTTOM = 28;
const MIN_VAL = -10000;
const MAX_VAL = 40000;

const FLIGHT_SEGMENTS: readonly [number, number, number, number, number, number, number, number][] = [
  [0.533, 0.01, 0.283, 0.14, 0.183, 0.24, 0.317, 0.38],
  [0.317, 0.38, 0.467, 0.52, 0.8, 0.58, 0.733, 0.74],
  [0.733, 0.74, 0.683, 0.86, 0.517, 0.93, 0.467, 0.99],
];

// Natural, asymmetric paper-plane glide (120px desktop corridor between 2 columns)
function buildFlightPath(w: number, h: number): string {
  const startX = (FLIGHT_SEGMENTS[0][0] * w).toFixed(1);
  const startY = (FLIGHT_SEGMENTS[0][1] * h).toFixed(1);
  const curves = FLIGHT_SEGMENTS.map(
    ([, , c1x, c1y, c2x, c2y, ex, ey]) =>
      `C ${(c1x * w).toFixed(1)} ${(c1y * h).toFixed(1)}, ${(c2x * w).toFixed(1)} ${(c2y * h).toFixed(1)}, ${(ex * w).toFixed(1)} ${(ey * h).toFixed(1)}`,
  ).join(' ');
  return `M ${startX} ${startY} ${curves}`;
}

interface FlightSample {
  s: number;
  x: number;
  y: number;
  angle: number;
}

function buildFlightLut(w: number, h: number): { samples: FlightSample[]; totalLen: number } {
  const samples: FlightSample[] = [];
  const stepsPerSeg = 64;
  let totalLen = 0;
  let prevX = FLIGHT_SEGMENTS[0][0] * w;
  let prevY = FLIGHT_SEGMENTS[0][1] * h;

  for (let segIdx = 0; segIdx < FLIGHT_SEGMENTS.length; segIdx++) {
    const [sxR, syR, c1xR, c1yR, c2xR, c2yR, exR, eyR] = FLIGHT_SEGMENTS[segIdx];
    const x0 = sxR * w;
    const y0 = syR * h;
    const x1 = c1xR * w;
    const y1 = c1yR * h;
    const x2 = c2xR * w;
    const y2 = c2yR * h;
    const x3 = exR * w;
    const y3 = eyR * h;

    const startI = segIdx === 0 ? 0 : 1;
    for (let i = startI; i <= stepsPerSeg; i++) {
      const t = i / stepsPerSeg;
      const mt = 1 - t;
      const px = mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
      const py = mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
      const dx = 3 * mt * mt * (x1 - x0) + 6 * mt * t * (x2 - x1) + 3 * t * t * (x3 - x2);
      const dy = 3 * mt * mt * (y1 - y0) + 6 * mt * t * (y2 - y1) + 3 * t * t * (y3 - y2);
      if (samples.length > 0) {
        totalLen += Math.hypot(px - prevX, py - prevY);
      }
      prevX = px;
      prevY = py;
      samples.push({
        s: totalLen,
        x: px,
        y: py,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
  }
  return { samples, totalLen: Math.max(1, totalLen) };
}

function sampleFlightLut(
  lut: { samples: FlightSample[]; totalLen: number },
  progress: number,
): { x: number; y: number; angle: number } {
  const { samples, totalLen } = lut;
  if (samples.length === 0) return { x: 0, y: 0, angle: 90 };
  const targetS = Math.max(0, Math.min(1, progress)) * totalLen;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= targetS) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.s - a.s;
  const f = span > 1e-6 ? (targetS - a.s) / span : 0;
  let deltaAngle = b.angle - a.angle;
  if (deltaAngle > 180) deltaAngle -= 360;
  if (deltaAngle < -180) deltaAngle += 360;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: a.angle + deltaAngle * f,
  };
}

function valueToY(val: number): number {
  const ratio = (val - MIN_VAL) / (MAX_VAL - MIN_VAL);
  return PAD_TOP + (1 - ratio) * (CHART_H - PAD_TOP - PAD_BOTTOM);
}

function indexToX(idx: number): number {
  return PAD_X + (idx / (BASELINE_POINTS.length - 1)) * (CHART_W - PAD_X - PAD_RIGHT);
}

function buildLinePath(points: number[]): string {
  return points
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${indexToX(i).toFixed(1)} ${valueToY(v).toFixed(1)}`)
    .join(' ');
}

function buildAreaPath(points: number[]): string {
  const line = buildLinePath(points);
  const lastX = indexToX(points.length - 1).toFixed(1);
  const firstX = indexToX(0).toFixed(1);
  const baseY = (CHART_H - PAD_BOTTOM).toFixed(1);
  return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
}

function formatUsd(val: number): string {
  const abs = Math.abs(Math.round(val)).toLocaleString('en-US');
  return val < 0 ? `-$${abs}` : `$${abs}`;
}

const Stage2ForecastCard = memo(function Stage2ForecastCard({ surfaceClass }: { surfaceClass: string }) {
  const [collected, setCollected] = useState(false);
  const [displayPoints, setDisplayPoints] = useState<number[]>(BASELINE_POINTS);
  const curveAnimRef = useRef<number | null>(null);
  const currentPointsRef = useRef<number[]>(BASELINE_POINTS);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const target = collected ? RESCUED_POINTS : BASELINE_POINTS;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      currentPointsRef.current = target;
      setDisplayPoints(target);
      return;
    }

    const start = [...currentPointsRef.current];
    const startTime = performance.now();
    const duration = 260;

    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = start.map((s, i) => s + (target[i] - s) * eased);
      currentPointsRef.current = next;
      setDisplayPoints(next);
      if (t < 1) {
        curveAnimRef.current = requestAnimationFrame(tick);
      }
    }

    if (curveAnimRef.current) cancelAnimationFrame(curveAnimRef.current);
    curveAnimRef.current = requestAnimationFrame(tick);
    return () => {
      if (curveAnimRef.current) cancelAnimationFrame(curveAnimRef.current);
    };
  }, [collected]);

  const lowVal = Math.min(...displayPoints);
  const zeroY = valueToY(0);
  const bufferY = valueToY(5000);
  const curveColor = collected ? 'var(--good)' : 'var(--critical)';

  return (
    <div className={cn(surfaceClass, 'order-2 md:order-1 md:mr-4 text-xs')}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-line bg-surface">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'w-2 h-2 rounded-full transition-colors duration-300',
              collected ? 'bg-good' : 'bg-critical',
            )}
          />
          <span className="font-medium text-ink tabular">
            Lowest: {formatUsd(lowVal)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollected((v) => !v)}
          className={cn(
            'pressable inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-medium',
            collected
              ? 'border-good/40 bg-good/10 text-good'
              : 'border-line bg-canvas text-ink hover:border-ink/35',
          )}
        >
          <span
            className={cn(
              'w-3 h-3 rounded flex items-center justify-center border transition-colors',
              collected ? 'border-[#059669] bg-[#059669] text-white' : 'border-muted',
            )}
          >
            {collected && <Check className="w-2 h-2" strokeWidth={2.5} />}
          </span>
          Collect INV-1042 (+$14k)
        </button>
      </div>

      <div className="p-4 sm:p-5 dot-grid bg-canvas/35">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label="13-week cash flow forecast"
        >
          <defs>
            <linearGradient id="cpPlaneArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={curveColor} stopOpacity="0.16" />
              <stop offset="100%" stopColor={curveColor} stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            x1={PAD_X}
            y1={bufferY}
            x2={CHART_W - PAD_RIGHT}
            y2={bufferY}
            stroke="var(--warning)"
            strokeOpacity="0.5"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
          <line
            x1={PAD_X}
            y1={zeroY}
            x2={CHART_W - PAD_RIGHT}
            y2={zeroY}
            stroke="var(--text-muted)"
            strokeOpacity="0.3"
            strokeWidth="1"
          />
          {[
            { y: valueToY(30000), label: '$30k', color: 'var(--text-muted)' },
            { y: zeroY, label: '$0', color: 'var(--text-muted)' },
            { y: valueToY(-10000), label: '-$10k', color: 'var(--text-muted)' },
          ].map((t) => (
            <text
              key={t.label}
              x={PAD_X - 7}
              y={t.y + 4}
              textAnchor="end"
              fill={t.color}
              className="text-[14px] md:text-[11px]"
            >
              {t.label}
            </text>
          ))}
          <text
            x={CHART_W - PAD_RIGHT - 2}
            y={bufferY - 5}
            textAnchor="end"
            fill="var(--warning)"
            className="text-[13px] md:text-[11px] font-medium"
          >
            Buf $5k
          </text>
          <path d={buildAreaPath(displayPoints)} fill="url(#cpPlaneArea)" />
          <path
            d={buildLinePath(displayPoints)}
            fill="none"
            stroke={curveColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transition: 'stroke 260ms ease' }}
          />
          {displayPoints.map((v, i) => {
            const cx = indexToX(i);
            const cy = valueToY(v);
            const isDip = i === 5;
            return (
              <g key={WEEK_LABELS[i]}>
                {isDip && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="6.5"
                    fill={curveColor}
                    fillOpacity="0.18"
                    style={{ transition: 'fill 260ms ease' }}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isDip ? 3.5 : 1.8}
                  fill={isDip ? curveColor : 'var(--bg-surface)'}
                  stroke={curveColor}
                  strokeWidth="1.5"
                  style={{ transition: 'fill 260ms ease, stroke 260ms ease' }}
                />
                {i % 3 === 0 && (
                  <text
                    x={cx}
                    y={CHART_H - 4}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    className="text-[14px] md:text-[11px]"
                  >
                    {WEEK_LABELS[i]}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});

export function LandingPage() {
  // Interactive preview states
  const [awsAdded, setAwsAdded] = useState(false);
  const [rentSaved, setRentSaved] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeNav, setActiveNav] = useState<LandingSectionId | null>(null);
  const navIndicator = useTabIndicator<HTMLElement>({
    activeKey: activeNav ?? '',
    enabled: Boolean(activeNav),
  });
  const navLockRef = useRef<{ target: LandingSectionId; until: number } | null>(null);

  // Scroll-gliding paper plane refs (desktop center corridor, 1:1 CSS pixel space)
  const trackRef = useRef<HTMLDivElement>(null);
  const corridorRef = useRef<HTMLDivElement>(null);
  const trailSvgRef = useRef<SVGSVGElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const [corridorSize, setCorridorSize] = useState({ w: 120, h: 1400 });
  const [visibleStages, setVisibleStages] = useState<Record<number, boolean>>({ 0: true });
  const stageRefs = useRef<(HTMLElement | null)[]>([]);

  // Reveal each stage cleanly when it enters the viewport (never washed out while readable)
  useEffect(() => {
    const els = stageRefs.current.filter((e): e is HTMLElement => e !== null);
    if (els.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const revealed: number[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idx = Number(entry.target.getAttribute('data-stage'));
          revealed.push(idx);
          obs.unobserve(entry.target);
        }
        if (revealed.length === 0) return;
        setVisibleStages((prev) => {
          let changed = false;
          for (const idx of revealed) {
            if (!prev[idx]) {
              changed = true;
              break;
            }
          }
          if (!changed) return prev;
          const next = { ...prev };
          for (const idx of revealed) next[idx] = true;
          return next;
        });
      },
      { threshold: 0.18 },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  // Measure desktop flight corridor size synchronously before paint
  useLayoutEffect(() => {
    const node = corridorRef.current;
    function measure() {
      const rect = corridorRef.current?.getBoundingClientRect();
      if (rect && rect.width > 10 && rect.height > 200) {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        setCorridorSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    }
    measure();
    const ro = typeof ResizeObserver !== 'undefined' && node ? new ResizeObserver(measure) : null;
    if (ro && node) ro.observe(node);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Smooth inertial paper-plane glide synced to scroll on desktop (pure GPU transform + clip-path, 0 DOM reads in scroll/rAF)
  useLayoutEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const lut = buildFlightLut(corridorSize.w, corridorSize.h);
    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    function updatePlane(p: number) {
      const pt = sampleFlightLut(lut, p);

      if (trailSvgRef.current) {
        const bottomClip = Math.max(0, corridorSize.h - pt.y);
        trailSvgRef.current.style.clipPath = `inset(0px 0px ${bottomClip.toFixed(1)}px 0px)`;
      }

      const enterT = smoothstep(0.0, 0.06, p);
      const exitT = 1 - smoothstep(0.9, 0.99, p);
      const vis = enterT * exitT;
      const scale = 0.86 + 0.14 * vis;
      const renderedAngle = pt.angle + (1 - exitT) * -8;

      if (planeRef.current) {
        planeRef.current.style.opacity = vis.toFixed(3);
        planeRef.current.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${renderedAngle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.opacity = (vis * 0.14).toFixed(3);
        shadowRef.current.style.transform = `translate3d(${(pt.x + 8).toFixed(1)}px, ${(pt.y + 14).toFixed(1)}px, 0) translate(-50%, -50%) rotate(${renderedAngle.toFixed(1)}deg) scale(${(scale * 0.88).toFixed(3)})`;
      }
    }

    if (reduced) {
      setVisibleStages({ 0: true, 1: true, 2: true, 3: true });
      updatePlane(1);
      return;
    }

    let target = 0;
    let current = 0;
    let rafId = 0;
    let lastTime = 0;
    let cachedDocTop = 0;
    let cachedHeight = corridorSize.h;
    let cachedStartOffset = 0;
    let cachedTotalTravel = Math.max(120, corridorSize.h);

    function syncGeometry() {
      const el = corridorRef.current ?? trackRef.current;
      if (!el || window.innerWidth < 768) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      cachedDocTop = rect.top + window.scrollY;
      cachedHeight = rect.height || corridorSize.h;
      cachedStartOffset = Math.min(vh * 0.65, cachedDocTop - 24);
      const endOffset = Math.min(vh * 0.82, cachedStartOffset + cachedHeight * 0.65);
      cachedTotalTravel = Math.max(120, cachedHeight - Math.max(0, endOffset - cachedStartOffset));
    }

    function computeTarget() {
      if (window.innerWidth < 768) return;
      const rectTop = cachedDocTop - window.scrollY;
      const raw = (cachedStartOffset - rectTop) / cachedTotalTravel;
      target = Math.max(0, Math.min(1, raw));
    }

    function tick(now: number) {
      rafId = 0;
      const dt = lastTime > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) : 1 / 60;
      lastTime = now;
      const alpha = 1 - Math.exp(-dt * 18);
      current += (target - current) * alpha;
      const done = Math.abs(target - current) < 0.0004;
      if (done) {
        current = target;
        lastTime = 0;
      }
      updatePlane(current);
      if (!done) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function onScroll() {
      computeTarget();
      if (!rafId && Math.abs(target - current) >= 0.0004) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function onResize() {
      syncGeometry();
      onScroll();
    }

    syncGeometry();
    computeTarget();
    current = target;
    updatePlane(current);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [corridorSize]);

  // Lightweight scrollspy for header navigation indicator (cached section tops -> 0 layout reads on scroll)
  useEffect(() => {
    let sectionTops: { id: LandingSectionId; top: number }[] = [];

    function syncSectionTops() {
      const next: { id: LandingSectionId; top: number }[] = [];
      for (const item of LANDING_NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el) {
          next.push({ id: item.id, top: el.getBoundingClientRect().top + window.scrollY });
        }
      }
      sectionTops = next;
    }

    function updateActiveNav() {
      if (sectionTops.length === 0) return;
      const lock = navLockRef.current;
      if (lock && performance.now() < lock.until) return;
      navLockRef.current = null;

      const vh = window.innerHeight || 800;
      const triggerY = window.scrollY + Math.min(220, vh * 0.28) + 64;
      const atBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 24;

      let matched: LandingSectionId | null = null;
      if (atBottom && sectionTops.length > 0) {
        matched = sectionTops[sectionTops.length - 1].id;
      } else {
        for (const sec of sectionTops) {
          if (triggerY >= sec.top) matched = sec.id;
        }
      }
      setActiveNav((prev) => (prev === matched ? prev : matched));
    }

    function cancelNavLock() {
      navLockRef.current = null;
    }

    syncSectionTops();
    updateActiveNav();

    const ro =
      typeof ResizeObserver !== 'undefined' && document.body
        ? new ResizeObserver(() => {
            syncSectionTops();
            updateActiveNav();
          })
        : null;
    if (ro && document.body) ro.observe(document.body);

    window.addEventListener('scroll', updateActiveNav, { passive: true });
    window.addEventListener('resize', syncSectionTops, { passive: true });
    window.addEventListener('wheel', cancelNavLock, { passive: true });
    window.addEventListener('touchstart', cancelNavLock, { passive: true });

    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', updateActiveNav);
      window.removeEventListener('resize', syncSectionTops);
      window.removeEventListener('wheel', cancelNavLock);
      window.removeEventListener('touchstart', cancelNavLock);
    };
  }, []);

  const handleSectionClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, targetId: string, navKey?: LandingSectionId) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const el = document.getElementById(targetId);
      if (!el) return;
      e.preventDefault();

      const key =
        navKey ??
        (targetId === 'preview'
          ? 'how-it-works'
          : (targetId as LandingSectionId));
      navLockRef.current = { target: key, until: performance.now() + 850 };
      setActiveNav(key);

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 64;
      const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - (headerHeight + 8));
      window.scrollTo({ top: targetTop, behavior: reduced ? 'auto' : 'smooth' });
      window.history.replaceState(null, '', `#${targetId}`);
    },
    [],
  );

  const s1Visible = Boolean(visibleStages[0]);
  const s2Visible = Boolean(visibleStages[1]);
  const s3Visible = Boolean(visibleStages[2]);
  const s4Visible = Boolean(visibleStages[3]);
  const flightPathD = useMemo(
    () => buildFlightPath(corridorSize.w, corridorSize.h),
    [corridorSize.w, corridorSize.h],
  );

  const cardSurfaceClass =
    'rounded-2xl bg-surface border border-line cp-card-elevated overflow-hidden';

  return (
    <div className="relative min-h-[100svh] text-ink flex flex-col">
      <HeroAura />

      {/* Solid Sticky Top Bar (zero bleed-through smudge) */}
      <header className="sticky top-0 z-30 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="relative w-full max-w-5xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="pressable flex items-center gap-2 shrink-0 min-h-[44px] sm:min-h-0 py-1.5 pr-1">
            <BrandMark />
            <span className="text-sm font-semibold text-ink">CashPilot</span>
          </Link>

          <nav
            ref={navIndicator.containerRef}
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-xs md:absolute md:left-1/2 md:-translate-x-1/2"
          >
            {LANDING_NAV_ITEMS.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  ref={navIndicator.registerTab(item.id)}
                  href={`#${item.id}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(e) => handleSectionClick(e, item.id, item.id)}
                  className={cn(
                    'pressable relative py-1.5 px-1 whitespace-nowrap transition-colors duration-150',
                    isActive ? 'text-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </a>
              );
            })}
            <span
              aria-hidden="true"
              data-ready={navIndicator.ready ? 'true' : 'false'}
              style={{
                clipPath: navIndicator.underlineClipPath ?? 'inset(0px 100% 0px 0px)',
                opacity: activeNav && navIndicator.underlineClipPath ? 1 : 0,
              }}
              className="cp-tab-indicator pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-ink rounded-full"
            />
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
            <Link
              href="/login"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium whitespace-nowrap"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* Centered Editorial Hero */}
        <section className="w-full max-w-3xl mx-auto px-5 sm:px-8 pt-12 pb-10 sm:pt-20 sm:pb-14 text-center space-y-6">
          <h1
            className="animate-fade-up font-serif text-4xl sm:text-[3.25rem] font-normal tracking-[-0.025em] text-ink leading-[1.08]"
            style={{ animationDelay: '0ms' }}
          >
            See your upcoming cash flow.
          </h1>
          <p
            className="animate-fade-up text-sm sm:text-[15px] text-ink-2 leading-relaxed max-w-md mx-auto"
            style={{ animationDelay: '40ms' }}
          >
            Upload a bank CSV or PDF. Track bills, late invoices, and cash dips without sharing a
            bank password.
          </p>
          <div
            className="animate-fade-up flex flex-wrap items-center justify-center gap-3 pt-2 text-xs sm:text-[13px]"
            style={{ animationDelay: '70ms' }}
          >
            <Link
              href="/signup"
              className="pressable inline-flex items-center justify-center w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-lg bg-ink text-canvas font-medium shadow-[0_1px_2px_rgba(9,9,11,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]"
            >
              Create free workspace
            </Link>
            <Link
              href="/login"
              className="pressable hidden sm:inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
            >
              Sign in
            </Link>
          </div>
        </section>

        {/* Paper-Plane Center Flight Corridor (md+) + 4 Symmetric Stages */}
        <div
          id="how-it-works"
          ref={trackRef}
          className="scroll-mt-16 relative w-full max-w-5xl mx-auto px-5 sm:px-8 pt-10 pb-16 sm:pt-14 sm:pb-24"
        >
          {/* S-Curve Flight Path & Origami Paper Plane (desktop center corridor, 1:1 CSS px) */}
          <div
            ref={corridorRef}
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute inset-y-8 left-1/2 -translate-x-1/2 w-[120px] z-10"
          >
            <svg
              ref={trailSvgRef}
              viewBox={`0 0 ${corridorSize.w} ${corridorSize.h}`}
              width={corridorSize.w}
              height={corridorSize.h}
              style={{ clipPath: 'inset(0px 0px 100% 0px)' }}
              className="w-full h-full overflow-visible will-change-[clip-path]"
            >
              {/* Soft, uniform airy dashed contrail — clipped smoothly on the GPU behind the plane */}
              <path
                d={flightPathD}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity="0.32"
                strokeWidth="1.4"
                strokeDasharray="4 6"
                strokeLinecap="round"
              />
            </svg>

            {/* Floating Ground Shadow beneath the Paper Plane (GPU transform-only) */}
            <div
              ref={shadowRef}
              style={{
                left: 0,
                top: 0,
                opacity: 0,
              }}
              className="absolute will-change-transform"
            >
              <svg viewBox="-22 -22 44 44" className="w-[42px] h-[42px] overflow-visible">
                <path d="M 19 0 L -15 -12 L -7 0 L -15 12 Z" fill="var(--text-primary)" />
              </svg>
            </div>

            {/* Sleek Aerodynamic Origami Paper Plane (GPU transform-only) */}
            <div
              ref={planeRef}
              style={{
                left: 0,
                top: 0,
                opacity: 0,
              }}
              className="absolute will-change-transform"
            >
              <svg viewBox="-22 -22 44 44" className="w-[42px] h-[42px] overflow-visible">
                {/* Upper swept wing */}
                <path
                  d="M 19 0 L -15 -12 L -7 -1.2 Z"
                  fill="var(--bg-surface)"
                  stroke="var(--text-primary)"
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                {/* Lower swept wing */}
                <path
                  d="M 19 0 L -7 1.2 L -15 12 Z"
                  fill="var(--bg-subtle)"
                  stroke="var(--text-primary)"
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                {/* Inner folded keel (3D origami depth) */}
                <path
                  d="M 19 0 L -9 0 L -6.5 5.2 Z"
                  fill="var(--text-primary)"
                  fillOpacity="0.16"
                />
                <path
                  d="M 19 0 L -7 -1.2 L -9.5 0 L -7 1.2 Z"
                  fill="var(--text-primary)"
                  fillOpacity="0.32"
                />
              </svg>
            </div>
          </div>

          {/* 4 Alternating Chapters */}
          <div className="space-y-16 md:space-y-32">
            {/* STAGE 1: Left Copy · Right Dot-Grid Visual */}
            <article
              ref={(el) => {
                stageRefs.current[0] = el;
              }}
              data-stage="0"
              className={cn(
                'grid grid-cols-1 md:grid-cols-[1fr_120px_1fr] items-center gap-8 md:gap-0 transition-[opacity,transform] duration-300',
                s1Visible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-55 translate-y-2',
              )}
              style={{ transitionTimingFunction: 'var(--ease-out)' }}
            >
              <div className="space-y-3 md:pr-8">
                <div className="text-xs font-medium text-muted">Statement import</div>
                <h2 className="font-serif text-2xl sm:text-[1.85rem] font-normal tracking-tight text-ink leading-snug">
                  Upload a bank CSV or PDF.
                </h2>
                <p className="text-sm text-ink-2 leading-relaxed">
                  Duplicates are skipped, internal transfers are paired, and running balances are
                  checked before saving.
                </p>
              </div>

              <div className="hidden md:block" />

              <div className={cn(cardSurfaceClass, 'md:ml-4 text-xs')}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-line bg-surface">
                  <span className="font-medium text-ink">city_bank_march.csv</span>
                  <span className="inline-flex items-center gap-1 text-good font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Balances match
                  </span>
                </div>
                <div className="divide-y divide-line bg-surface">
                  <div
                    className={cn(
                      'px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
                      s1Visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                    )}
                    style={{ transitionDelay: '40ms', transitionTimingFunction: 'var(--ease-out)' }}
                  >
                    <div>
                      <div className="font-medium text-ink">Stripe Payout</div>
                      <div className="text-[11px] text-muted mt-0.5">Sales · 2026-03-14</div>
                    </div>
                    <span className="tabular font-medium text-good shrink-0">+$11,200</span>
                  </div>
                  <div
                    className={cn(
                      'px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
                      s1Visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                    )}
                    style={{ transitionDelay: '70ms', transitionTimingFunction: 'var(--ease-out)' }}
                  >
                    <div>
                      <div className="font-medium text-ink">
                        Transfer to Payroll
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-subtle text-[11px] text-muted font-normal">
                          Paired
                        </span>
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">Excluded from revenue</div>
                    </div>
                    <span className="tabular text-muted shrink-0">-$5,000</span>
                  </div>
                  <div
                    className={cn(
                      'px-4 sm:px-5 py-3.5 bg-canvas/45 flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
                      s1Visible ? 'opacity-65 translate-y-0' : 'opacity-0 translate-y-2',
                    )}
                    style={{ transitionDelay: '95ms', transitionTimingFunction: 'var(--ease-out)' }}
                  >
                    <div>
                      <div className="font-medium text-ink">
                        AWS Cloud
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-subtle text-[11px] text-muted font-normal">
                          Duplicate skipped
                        </span>
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">Software · 2026-03-12</div>
                    </div>
                    <span className="tabular text-muted shrink-0">-$640</span>
                  </div>
                </div>
              </div>
            </article>

            {/* STAGE 2: Left Interactive Visual · Right Copy */}
            <article
              id="preview"
              ref={(el) => {
                stageRefs.current[1] = el;
              }}
              data-stage="1"
              className={cn(
                'scroll-mt-24 grid grid-cols-1 md:grid-cols-[1fr_120px_1fr] items-center gap-8 md:gap-0 transition-[opacity,transform] duration-300',
                s2Visible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-55 translate-y-2',
              )}
              style={{ transitionTimingFunction: 'var(--ease-out)' }}
            >
              <Stage2ForecastCard surfaceClass={cardSurfaceClass} />

              <div className="hidden md:block md:order-2" />

              <div className="order-1 md:order-3 space-y-3 md:pl-8">
                <div className="text-xs font-medium text-muted">Cash flow forecast</div>
                <h2 className="font-serif text-2xl sm:text-[1.85rem] font-normal tracking-tight text-ink leading-snug">
                  Catch cash dips before they hit.
                </h2>
                <p className="text-sm text-ink-2 leading-relaxed">
                  See your lowest balance across 4 to 26 weeks between payroll, rent, and late
                  invoices. Test scenarios in one click.
                </p>
              </div>
            </article>

            {/* STAGE 3: Left Copy · Right Dot-Grid Visual */}
            <article
              ref={(el) => {
                stageRefs.current[2] = el;
              }}
              data-stage="2"
              className={cn(
                'grid grid-cols-1 md:grid-cols-[1fr_120px_1fr] items-center gap-8 md:gap-0 transition-[opacity,transform] duration-300',
                s3Visible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-55 translate-y-2',
              )}
              style={{ transitionTimingFunction: 'var(--ease-out)' }}
            >
              <div className="space-y-3 md:pr-8">
                <div className="text-xs font-medium text-muted">Bills &amp; invoices</div>
                <h2 className="font-serif text-2xl sm:text-[1.85rem] font-normal tracking-tight text-ink leading-snug">
                  Keep bills and invoices in one place.
                </h2>
                <p className="text-sm text-ink-2 leading-relaxed">
                  Recurring charges are detected from your statements. Track unpaid customer
                  invoices and expected payment dates.
                </p>
              </div>

              <div className="hidden md:block" />

              <div className={cn(cardSurfaceClass, 'md:ml-4 text-xs')}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-line bg-surface">
                  <span className="font-medium text-ink">Upcoming &amp; overdue</span>
                  <span className="text-muted">Synced to forecast</span>
                </div>
                <div className="p-4 sm:p-5 bg-canvas/45 space-y-2.5">
                  <div className="p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-ink">Team Payroll</div>
                      <div className="text-[11px] text-muted mt-0.5">Monthly · Due in 14 days</div>
                    </div>
                    <span className="tabular font-medium text-ink shrink-0">-$9,500</span>
                  </div>
                  <div className="p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-ink">AWS Cloud (detected)</div>
                      <div className="text-[11px] text-muted mt-0.5">Recurring · $640/mo</div>
                    </div>
                    {awsAdded ? (
                      <button
                        type="button"
                        aria-pressed={true}
                        title="Click to reset preview"
                        onClick={() => setAwsAdded(false)}
                        className="pressable inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-0 py-2 px-2 text-good font-medium shrink-0 hover:opacity-80"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        Added
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={false}
                        onClick={() => setAwsAdded(true)}
                        className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-ink text-canvas font-medium shrink-0"
                      >
                        Add to forecast
                      </button>
                    )}
                  </div>
                  <div className="p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">Acme Retail · INV-1042</div>
                      <div className="text-[11px] text-critical mt-0.5">Overdue by 12 days</div>
                    </div>
                    <span className="tabular font-medium text-good shrink-0">+$14,000</span>
                  </div>
                </div>
              </div>
            </article>

            {/* STAGE 4: Left Interactive AI Visual · Right Copy */}
            <article
              ref={(el) => {
                stageRefs.current[3] = el;
              }}
              data-stage="3"
              className={cn(
                'grid grid-cols-1 md:grid-cols-[1fr_120px_1fr] items-center gap-8 md:gap-0 transition-[opacity,transform] duration-300',
                s4Visible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-55 translate-y-2',
              )}
              style={{ transitionTimingFunction: 'var(--ease-out)' }}
            >
              <div className={cn(cardSurfaceClass, 'order-2 md:order-1 md:mr-4 text-xs')}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-line bg-surface">
                  <span className="font-medium text-ink">Ask CashPilot</span>
                  <span className="text-muted">1-click actions</span>
                </div>
                <div className="p-4 sm:p-5 bg-canvas/45 space-y-3">
                  <div
                    className={cn(
                      'flex justify-end transition-[opacity,transform] duration-[240ms]',
                      s4Visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                    )}
                    style={{ transitionDelay: '40ms', transitionTimingFunction: 'var(--ease-out)' }}
                  >
                    <div className="px-3.5 py-2 rounded-2xl rounded-br-sm bg-ink text-canvas max-w-[85%]">
                      Schedule monthly office rent $2,500
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <div
                      className={cn(
                        'px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-surface border border-line text-ink max-w-[92%] leading-relaxed transition-[opacity,transform] duration-[240ms]',
                        s4Visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                      )}
                      style={{ transitionDelay: '70ms', transitionTimingFunction: 'var(--ease-out)' }}
                    >
                      Drafted a monthly bill for Office Rent ($2,500). Confirm below to add it to
                      your forecast.
                    </div>
                    <div
                      className={cn(
                        'rounded-xl border border-line bg-surface p-3.5 space-y-2.5 transition-[opacity,transform] duration-[240ms]',
                        s4Visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                      )}
                      style={{ transitionDelay: '95ms', transitionTimingFunction: 'var(--ease-out)' }}
                    >
                      <div className="font-medium text-ink">
                        Schedule Office Rent ($2,500, monthly)
                      </div>
                      {rentSaved ? (
                        <button
                          type="button"
                          aria-pressed={true}
                          title="Click to reset preview"
                          onClick={() => setRentSaved(false)}
                          className="pressable inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-0 py-2 px-2 text-good font-medium hover:opacity-80"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          Saved to workspace
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-pressed={false}
                          onClick={() => setRentSaved(true)}
                          className="pressable inline-flex items-center justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium"
                        >
                          Confirm &amp; Save
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="hidden md:block md:order-2" />

              <div className="order-1 md:order-3 space-y-3 md:pl-8">
                <div className="text-xs font-medium text-muted">Assistant</div>
                <h2 className="font-serif text-2xl sm:text-[1.85rem] font-normal tracking-tight text-ink leading-snug">
                  Ask questions or update bills from chat.
                </h2>
                <p className="text-sm text-ink-2 leading-relaxed">
                  Check a hiring plan, verify a loan’s real annual rate, or schedule a bill with
                  one click.
                </p>
              </div>
            </article>
          </div>
        </div>

        {/* Clean Editorial Plans */}
        <div id="pricing" className="scroll-mt-16">
          <section className="w-full max-w-4xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-8">
            <div className="text-center space-y-2">
              <div className="text-xs font-medium text-muted">Plans</div>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
                Simple plans for small businesses.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
              <div className="rounded-2xl bg-surface border border-line p-6 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink text-sm">Free</span>
                    <span className="font-serif text-2xl text-ink">$0</span>
                  </div>
                  <p className="text-ink-2 leading-relaxed">
                    Core cash flow planning and tracking for self-funded businesses.
                  </p>
                  <ul className="space-y-2 text-xs sm:text-[13px] text-ink-2 pt-1">
                    <li>· CSV &amp; digital PDF statement import</li>
                    <li>· 4 to 26-week forecast &amp; scenario testing</li>
                    <li>· Bills, overdue invoices &amp; loan rate check</li>
                    <li>· Quick assistant (or connect your own AI key)</li>
                  </ul>
                </div>
                <Link
                  href="/signup"
                  className="pressable inline-flex items-center justify-center w-full min-h-[44px] text-center py-2.5 rounded-lg border border-line bg-canvas text-ink text-xs sm:text-[13px] font-medium hover:border-ink/30"
                >
                  Create free workspace
                </Link>
              </div>

              <div className="rounded-2xl bg-surface border border-ink/25 p-6 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink text-sm">Pro</span>
                    <span className="font-serif text-2xl text-ink">
                      $9<span className="font-sans text-xs text-muted">/mo</span>
                    </span>
                  </div>
                  <p className="text-ink-2 leading-relaxed">
                    Full AI financial assistant included, with pay-as-you-go top-ups when you need extra runway.
                  </p>
                  <ul className="space-y-2 text-xs sm:text-[13px] text-ink-2 pt-1">
                    <li>· Everything in Free</li>
                    <li>· Full AI assistant (~550 questions/mo · 3M tokens)</li>
                    <li>· Pay-as-you-go +2M token packs ($3, never expire)</li>
                    <li>· Instant spending, runway &amp; 1-click bill/invoice drafts</li>
                  </ul>
                </div>
                <Link
                  href="/signup"
                  className="pressable inline-flex items-center justify-center w-full min-h-[44px] text-center py-2.5 rounded-lg bg-ink text-canvas text-xs sm:text-[13px] font-medium"
                >
                  Start with Pro
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Clean Editorial FAQ */}
        <div id="faq" className="scroll-mt-16">
          <section className="w-full max-w-3xl mx-auto px-5 sm:px-8 py-14 sm:py-16 space-y-8">
            <div className="text-center space-y-2">
              <div className="text-xs font-medium text-muted">Questions</div>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
                Common questions
              </h2>
            </div>

            <div className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                const btnId = `faq-btn-${idx}`;
                const panelId = `faq-panel-${idx}`;
                return (
                  <div key={item.q}>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-canvas/60 active:bg-canvas/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/25 transition-colors"
                    >
                      <span className="text-[13px] font-medium text-ink leading-snug">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={cn(
                          'w-4 h-4 text-muted shrink-0 transition-transform duration-200 [transition-timing-function:var(--ease-out)]',
                          isOpen && 'rotate-180',
                        )}
                        strokeWidth={1.6}
                      />
                    </button>
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={btnId}
                      className="cp-collapse"
                      data-open={isOpen ? 'true' : 'false'}
                    >
                      <div className="cp-collapse-inner">
                        <div className="px-5 sm:px-6 pr-12 sm:pr-14 pb-4 text-xs sm:text-[13px] text-ink-2 leading-relaxed text-pretty">
                          {item.a}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Clean Final CTA */}
        <div>
          <section className="w-full max-w-3xl mx-auto px-5 sm:px-8 py-14 sm:py-16 text-center space-y-5">
            <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-ink">
              Start with a statement or sample data.
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-[13px]">
              <Link
                href="/signup"
                className="pressable inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-ink text-canvas font-medium"
              >
                Get started free
              </Link>
              <Link
                href="/apr-checker"
                className="pressable inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
              >
                Check a loan rate
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Structured SaaS Footer */}
      <footer className="relative z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="w-full max-w-5xl mx-auto pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 py-12 space-y-10">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-8 text-xs">
            <div className="col-span-2 sm:col-span-6 space-y-2.5">
              <Link href="/" className="pressable inline-flex items-center gap-2 min-h-[44px] sm:min-h-0">
                <BrandMark />
                <span className="text-sm font-semibold text-ink">CashPilot</span>
              </Link>
              <p className="text-muted max-w-[240px] leading-relaxed">
                Cash flow planning for businesses.
              </p>
            </div>

            <div className="sm:col-span-3 space-y-2.5">
              <div className="font-medium text-ink">Product</div>
              <ul className="space-y-0.5 text-muted">
                <li>
                  <a
                    href="#how-it-works"
                    onClick={(e) => handleSectionClick(e, 'how-it-works', 'how-it-works')}
                    className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors"
                  >
                    Statement import
                  </a>
                </li>
                <li>
                  <a
                    href="#preview"
                    onClick={(e) => handleSectionClick(e, 'preview', 'how-it-works')}
                    className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors"
                  >
                    Cash flow forecast
                  </a>
                </li>
                <li>
                  <a
                    href="#pricing"
                    onClick={(e) => handleSectionClick(e, 'pricing', 'pricing')}
                    className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors"
                  >
                    Plans &amp; pricing
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => handleSectionClick(e, 'faq', 'faq')}
                    className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors"
                  >
                    Common questions
                  </a>
                </li>
                <li>
                  <Link href="/apr-checker" className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors">
                    Loan rate check
                  </Link>
                </li>
              </ul>
            </div>

            <div className="sm:col-span-3 space-y-2.5">
              <div className="font-medium text-ink">Account</div>
              <ul className="space-y-0.5 text-muted">
                <li>
                  <Link href="/signup" className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors">
                    Create workspace
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors">
                    Sign in
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-line flex flex-wrap items-center justify-between gap-3 sm:grid sm:grid-cols-12 sm:gap-8 text-xs text-muted">
            <span className="sm:col-span-9">© {new Date().getFullYear()} CashPilot. All rights reserved.</span>
            <div className="sm:col-span-3 flex items-center gap-4">
              <Link href="/privacy" className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="inline-flex items-center py-2.5 sm:py-1.5 hover:text-ink transition-colors">
                Terms
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
