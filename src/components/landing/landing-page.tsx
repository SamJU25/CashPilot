'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronDown } from 'lucide-react';
import { BrandMark } from '@/components/ui/brand-mark';
import { cn } from '@/lib/utils';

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

// Natural, asymmetric paper-plane glide (120px desktop corridor between 2 columns)
function buildFlightPath(w: number, h: number): string {
  const x = (ratio: number) => (ratio * w).toFixed(1);
  const y = (ratio: number) => (ratio * h).toFixed(1);
  return (
    `M ${x(0.533)} ${y(0.01)} ` +
    `C ${x(0.283)} ${y(0.14)}, ${x(0.183)} ${y(0.24)}, ${x(0.317)} ${y(0.38)} ` +
    `C ${x(0.467)} ${y(0.52)}, ${x(0.8)} ${y(0.58)}, ${x(0.733)} ${y(0.74)} ` +
    `C ${x(0.683)} ${y(0.86)}, ${x(0.517)} ${y(0.93)}, ${x(0.467)} ${y(0.99)}`
  );
}

// Graceful centered horizontal curved glide between Hero and Stage 1 on mobile
function buildMobileSweepPath(w: number, h: number): string {
  const x = (ratio: number) => (ratio * w).toFixed(1);
  const y = (ratio: number) => (ratio * h).toFixed(1);
  return `M ${x(0.07)} ${y(0.66)} C ${x(0.31)} ${y(0.12)}, ${x(0.67)} ${y(0.12)}, ${x(0.91)} ${y(0.74)}`;
}

function OrigamiPlaneGlyph({ className }: { className: string }) {
  return (
    <svg viewBox="-22 -22 44 44" className={className}>
      <path
        d="M 19 0 L -15 -12 L -7 -1.2 Z"
        fill="var(--bg-surface)"
        stroke="var(--text-primary)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M 19 0 L -7 1.2 L -15 12 Z"
        fill="var(--bg-subtle)"
        stroke="var(--text-primary)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M 19 0 L -9 0 L -6.5 5.2 Z" fill="var(--text-primary)" fillOpacity="0.16" />
      <path d="M 19 0 L -7 -1.2 L -9.5 0 L -7 1.2 Z" fill="var(--text-primary)" fillOpacity="0.32" />
    </svg>
  );
}

function OrigamiShadowGlyph({ className }: { className: string }) {
  return (
    <svg viewBox="-22 -22 44 44" className={className}>
      <path d="M 19 0 L -15 -12 L -7 0 L -15 12 Z" fill="var(--text-primary)" />
    </svg>
  );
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

export function LandingPage() {
  // Interactive preview states
  const [collected, setCollected] = useState(false);
  const [displayPoints, setDisplayPoints] = useState<number[]>(BASELINE_POINTS);
  const curveAnimRef = useRef<number | null>(null);
  const currentPointsRef = useRef<number[]>(BASELINE_POINTS);
  const [awsAdded, setAwsAdded] = useState(false);
  const [rentSaved, setRentSaved] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Scroll-gliding paper plane refs (1:1 CSS pixel space, pure GPU DOM updates)
  const trackRef = useRef<HTMLDivElement>(null);
  const corridorRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const [corridorSize, setCorridorSize] = useState({ w: 120, h: 1400 });

  const mobileCorridorRef = useRef<HTMLDivElement>(null);
  const mobilePathRef = useRef<SVGPathElement>(null);
  const mobilePlaneRef = useRef<HTMLDivElement>(null);
  const mobileShadowRef = useRef<HTMLDivElement>(null);
  const [mobileCorridorSize, setMobileCorridorSize] = useState({ w: 320, h: 68 });

  const [visibleStages, setVisibleStages] = useState<Record<number, boolean>>({ 0: true });
  const stageRefs = useRef<(HTMLElement | null)[]>([]);

  // Reveal each stage cleanly when it enters the viewport (never washed out while readable)
  useEffect(() => {
    const els = stageRefs.current.filter((e): e is HTMLElement => e !== null);
    if (els.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        setVisibleStages((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            const idx = Number(entry.target.getAttribute('data-stage'));
            if (entry.isIntersecting) next[idx] = true;
          }
          return next;
        });
      },
      { threshold: 0.18 },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  // Measure visible flight corridor size so SVG path stays 1:1 CSS pixels
  useEffect(() => {
    function measure() {
      const desktopRect = corridorRef.current?.getBoundingClientRect();
      if (desktopRect && desktopRect.width > 10 && desktopRect.height > 200) {
        const w = Math.round(desktopRect.width);
        const h = Math.round(desktopRect.height);
        setCorridorSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
      const mobileRect = mobileCorridorRef.current?.getBoundingClientRect();
      if (mobileRect && mobileRect.width > 60 && mobileRect.height > 20) {
        const w = Math.round(mobileRect.width);
        const h = Math.round(mobileRect.height);
        setMobileCorridorSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    }
    measure();
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Smooth inertial paper-plane glide synced to scroll in 1:1 CSS pixel space (zero React re-renders)
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    function applyPlanePose(
      path: SVGPathElement | null,
      planeEl: HTMLDivElement | null,
      shadowEl: HTMLDivElement | null,
      p: number,
      opts: { fadeIn: boolean; shadowDx: number; shadowDy: number; exitDipDeg: number },
    ) {
      if (!path) return;
      const totalLen = path.getTotalLength();
      const dist = p * totalLen;
      const pt = path.getPointAtLength(dist);
      const ahead = path.getPointAtLength(Math.min(totalLen, dist + 4));
      const behind = path.getPointAtLength(Math.max(0, dist - 4));
      const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;

      path.style.strokeDasharray = `${totalLen}`;
      path.style.strokeDashoffset = `${Math.max(0, totalLen * (1 - p))}`;

      const enterT = opts.fadeIn ? smoothstep(0.0, 0.06, p) : 1;
      const exitT = 1 - smoothstep(0.9, 0.99, p);
      const vis = enterT * exitT;
      const airBuoyancy = Math.sin(p * Math.PI * (opts.fadeIn ? 6 : 2)) * 0.035;
      const scale = (opts.fadeIn ? 0.72 + 0.28 * vis : 0.84 + 0.16 * vis) + airBuoyancy * vis;
      const renderedAngle = angle + (1 - exitT) * opts.exitDipDeg;

      if (planeEl) {
        planeEl.style.opacity = vis.toFixed(3);
        planeEl.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${renderedAngle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }
      if (shadowEl) {
        shadowEl.style.opacity = (vis * 0.16).toFixed(3);
        shadowEl.style.transform = `translate3d(${(pt.x + opts.shadowDx).toFixed(1)}px, ${(pt.y + opts.shadowDy).toFixed(1)}px, 0) translate(-50%, -50%) rotate(${renderedAngle.toFixed(1)}deg) scale(${(scale * 0.88).toFixed(3)})`;
      }
    }

    function updateActivePlane(p: number) {
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      if (isDesktop) {
        applyPlanePose(pathRef.current, planeRef.current, shadowRef.current, p, {
          fadeIn: true,
          shadowDx: 8,
          shadowDy: 14,
          exitDipDeg: -10,
        });
      } else {
        applyPlanePose(mobilePathRef.current, mobilePlaneRef.current, mobileShadowRef.current, p, {
          fadeIn: false,
          shadowDx: 4,
          shadowDy: 11,
          exitDipDeg: 8,
        });
      }
    }

    if (reduced) {
      setVisibleStages({ 0: true, 1: true, 2: true, 3: true });
      applyPlanePose(pathRef.current, planeRef.current, shadowRef.current, 1, {
        fadeIn: true,
        shadowDx: 8,
        shadowDy: 14,
        exitDipDeg: -10,
      });
      applyPlanePose(mobilePathRef.current, mobilePlaneRef.current, mobileShadowRef.current, 0.78, {
        fadeIn: false,
        shadowDx: 4,
        shadowDy: 11,
        exitDipDeg: 0,
      });
      return;
    }

    let target = 0;
    let current = 0;
    let rafId = 0;

    function computeTarget() {
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      if (!isDesktop) {
        const mobileEl = mobileCorridorRef.current;
        if (!mobileEl) return;
        const rect = mobileEl.getBoundingClientRect();
        const elDocTop = rect.top + window.scrollY;
        const maxScroll = Math.max(200, elDocTop - 60);
        const raw = 0.16 + 0.84 * (window.scrollY / maxScroll);
        target = Math.max(0, Math.min(1, raw));
        return;
      }

      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const elDocTop = rect.top + window.scrollY;
      const startOffset = Math.min(vh * 0.62, elDocTop - 24);
      const endOffset = vh * 0.85;
      const totalTravel = Math.max(1, rect.height - Math.max(0, endOffset - startOffset));
      const raw = (startOffset - rect.top) / totalTravel;
      target = Math.max(0, Math.min(1, raw));
    }

    function tick() {
      rafId = 0;
      current += (target - current) * 0.16;
      const done = Math.abs(target - current) < 0.0005;
      if (done) {
        current = target;
      }
      updateActivePlane(current);
      if (!done) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function onViewportChange() {
      computeTarget();
      if (!rafId && Math.abs(target - current) >= 0.0005) {
        rafId = requestAnimationFrame(tick);
      }
    }

    computeTarget();
    current = target;
    updateActivePlane(current);

    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });

    return () => {
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [corridorSize, mobileCorridorSize]);

  // Smooth SVG curve morphing on Stage 2 toggle
  useEffect(() => {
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

  const s1Visible = Boolean(visibleStages[0]);
  const s2Visible = Boolean(visibleStages[1]);
  const s3Visible = Boolean(visibleStages[2]);
  const s4Visible = Boolean(visibleStages[3]);
  const flightPathD = buildFlightPath(corridorSize.w, corridorSize.h);
  const mobileFlightPathD = buildMobileSweepPath(mobileCorridorSize.w, mobileCorridorSize.h);

  const cardSurfaceClass =
    'rounded-2xl bg-surface border border-line shadow-[0_1px_2px_rgba(0,0,0,0.03),0_10px_28px_rgba(0,0,0,0.04)] overflow-hidden';

  return (
    <div className="min-h-[100svh] bg-canvas text-ink flex flex-col">
      {/* Solid Sticky Top Bar (zero bleed-through smudge) */}
      <header className="sticky top-0 z-30 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="w-full max-w-5xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 shrink-0 py-1.5">
            <BrandMark />
            <span className="text-sm font-semibold text-ink">CashPilot</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-3 text-xs shrink-0">
            <a
              href="#pricing"
              className="pressable inline-flex items-center px-2.5 py-2 rounded-lg text-ink-2 hover:text-ink font-medium whitespace-nowrap"
            >
              Plans
            </a>
            <Link
              href="/login"
              className="pressable inline-flex items-center px-2.5 sm:px-3 py-2 rounded-lg border border-line bg-canvas text-ink font-medium hover:border-ink/30 whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="pressable inline-flex items-center px-3 sm:px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium whitespace-nowrap"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Centered Editorial Hero */}
        <section className="w-full max-w-3xl mx-auto px-5 sm:px-8 pt-12 pb-3 sm:pt-20 md:pb-14 text-center space-y-6">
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
              className="pressable inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-ink text-canvas font-medium"
            >
              Create free workspace
            </Link>
            <Link
              href="/login"
              className="pressable inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink/30"
            >
              Sign in
            </Link>
          </div>
          <div
            className="animate-fade-up flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[13px] text-muted pt-1"
            style={{ animationDelay: '95ms' }}
          >
            <span>Sample data included</span>
            <span aria-hidden="true">·</span>
            <span>4 to 26-week forecast</span>
            <span aria-hidden="true">·</span>
            <span>15+ currencies</span>
          </div>
          {/* Mobile-Only Centered Curved Flight Glide (Hero -> Stage 1) */}
          <div
            ref={mobileCorridorRef}
            aria-hidden="true"
            className="md:hidden pointer-events-none relative w-full max-w-[330px] mx-auto h-[68px] pt-1"
          >
            <svg
              viewBox={`0 0 ${mobileCorridorSize.w} ${mobileCorridorSize.h}`}
              width={mobileCorridorSize.w}
              height={mobileCorridorSize.h}
              className="w-full h-full overflow-visible"
            >
              <defs>
                <mask id="cpTrailRevealMobile">
                  <path
                    ref={mobilePathRef}
                    d={mobileFlightPathD}
                    fill="none"
                    stroke="white"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={Math.ceil(mobileCorridorSize.w * 1.35)}
                    strokeDashoffset={Math.ceil(mobileCorridorSize.w * 1.35)}
                  />
                </mask>
              </defs>
              <path
                d={mobileFlightPathD}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity="0.34"
                strokeWidth="1.4"
                strokeDasharray="4 6"
                strokeLinecap="round"
                mask="url(#cpTrailRevealMobile)"
              />
            </svg>
            <div
              ref={mobileShadowRef}
              style={{ left: 0, top: 0, opacity: 0 }}
              className="absolute will-change-transform"
            >
              <OrigamiShadowGlyph className="w-[30px] h-[30px] overflow-visible" />
            </div>
            <div
              ref={mobilePlaneRef}
              style={{ left: 0, top: 0, opacity: 0 }}
              className="absolute will-change-transform"
            >
              <OrigamiPlaneGlyph className="w-[30px] h-[30px] overflow-visible" />
            </div>
          </div>
        </section>

        {/* Full-width hairline divider */}
        <div className="border-t border-line" />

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
              viewBox={`0 0 ${corridorSize.w} ${corridorSize.h}`}
              width={corridorSize.w}
              height={corridorSize.h}
              className="w-full h-full overflow-visible"
            >
              <defs>
                {/* Mask reveals the airy dashed trail ONLY behind the paper plane's tail */}
                <mask id="cpTrailRevealDesktop">
                  <path
                    ref={pathRef}
                    d={flightPathD}
                    fill="none"
                    stroke="white"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={Math.ceil(corridorSize.h * 1.35)}
                    strokeDashoffset={Math.ceil(corridorSize.h * 1.35)}
                  />
                </mask>
              </defs>

              {/* Soft, uniform airy dashed contrail — appears only where the plane has flown */}
              <path
                d={flightPathD}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity="0.32"
                strokeWidth="1.4"
                strokeDasharray="4 6"
                strokeLinecap="round"
                mask="url(#cpTrailRevealDesktop)"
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
              <OrigamiShadowGlyph className="w-[42px] h-[42px] overflow-visible" />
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
              <OrigamiPlaneGlyph className="w-[42px] h-[42px] overflow-visible" />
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
                <div className="p-4 sm:p-5 dot-grid space-y-2.5">
                  <div
                    className={cn(
                      'p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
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
                      'p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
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
                      'p-3 sm:p-3.5 rounded-xl bg-surface/80 border border-line flex items-center justify-between gap-2 transition-[opacity,transform] duration-[240ms]',
                      s1Visible ? 'opacity-55 translate-y-0' : 'opacity-0 translate-y-2',
                    )}
                    style={{ transitionDelay: '95ms', transitionTimingFunction: 'var(--ease-out)' }}
                  >
                    <div className="font-medium text-ink">
                      AWS Cloud
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-subtle text-[11px] text-muted font-normal">
                        Duplicate skipped
                      </span>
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
              <div className={cn(cardSurfaceClass, 'order-2 md:order-1 md:mr-4 text-xs')}>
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
                      'pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium',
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

                <div className="p-4 sm:p-5 dot-grid">
                  <div className="rounded-xl bg-surface border border-line p-3 sm:p-3.5">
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
              </div>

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
                <div className="p-4 sm:p-5 dot-grid space-y-2.5">
                  <div className="p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">Team Payroll</div>
                      <div className="text-[11px] text-muted mt-0.5">Monthly · Due in 14 days</div>
                    </div>
                    <span className="tabular font-medium text-ink shrink-0">-$9,500</span>
                  </div>
                  <div className="p-3 sm:p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">AWS Cloud (detected)</div>
                      <div className="text-[11px] text-muted mt-0.5">Recurring · $640/mo</div>
                    </div>
                    {awsAdded ? (
                      <button
                        type="button"
                        aria-pressed={true}
                        title="Click to reset preview"
                        onClick={() => setAwsAdded(false)}
                        className="pressable inline-flex items-center gap-1 py-2 px-1 text-good font-medium shrink-0 hover:opacity-80"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        Added
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={false}
                        onClick={() => setAwsAdded(true)}
                        className="pressable px-3 py-2 rounded-lg bg-ink text-canvas font-medium shrink-0"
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
                <div className="p-4 sm:p-5 dot-grid space-y-3">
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
                      Drafted a monthly bill for Office Rent ($2,500.00). Confirm below to add it to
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
                        Schedule Office Rent ($2,500.00, monthly)
                      </div>
                      {rentSaved ? (
                        <button
                          type="button"
                          aria-pressed={true}
                          title="Click to reset preview"
                          onClick={() => setRentSaved(false)}
                          className="pressable inline-flex items-center gap-1 py-2 px-1 text-good font-medium hover:opacity-80"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          Saved to workspace
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-pressed={false}
                          onClick={() => setRentSaved(true)}
                          className="pressable px-3.5 py-2 rounded-lg bg-ink text-canvas font-medium"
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
        <div id="pricing" className="scroll-mt-16 border-t border-line">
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
                  <ul className="space-y-2 text-xs sm:text-[13px] text-muted pt-1">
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
                  <ul className="space-y-2 text-xs sm:text-[13px] text-muted pt-1">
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
        <div id="faq" className="scroll-mt-16 border-t border-line">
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
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-canvas/60 active:bg-canvas/80 transition-colors"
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
                    <div className="cp-collapse" data-open={isOpen ? 'true' : 'false'}>
                      <div className="cp-collapse-inner">
                        <div className="px-5 sm:px-6 pb-4 text-xs sm:text-[13px] text-ink-2 leading-relaxed">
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
        <div className="border-t border-line">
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
      <footer className="border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="w-full max-w-5xl mx-auto px-5 sm:px-8 py-12 space-y-10">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-8 text-xs">
            <div className="col-span-2 sm:col-span-6 space-y-2.5">
              <Link href="/" className="inline-flex items-center gap-2">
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
                  <a href="#how-it-works" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Statement import
                  </a>
                </li>
                <li>
                  <a href="#preview" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Cash flow forecast
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Plans &amp; pricing
                  </a>
                </li>
                <li>
                  <a href="#faq" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Common questions
                  </a>
                </li>
                <li>
                  <Link href="/apr-checker" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Loan rate check
                  </Link>
                </li>
              </ul>
            </div>

            <div className="sm:col-span-3 space-y-2.5">
              <div className="font-medium text-ink">Account</div>
              <ul className="space-y-0.5 text-muted">
                <li>
                  <Link href="/signup" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Create workspace
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-line flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span>© {new Date().getFullYear()} CashPilot. All rights reserved.</span>
            <div className="flex items-center gap-4">
              <Link href="/privacy" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="inline-flex items-center py-1.5 hover:text-ink transition-colors">
                Terms
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
