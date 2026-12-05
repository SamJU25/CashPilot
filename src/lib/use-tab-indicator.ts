'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface TabIndicatorOptions {
  /** Current active tab identifier matching a key passed to registerTab. */
  activeKey: string;
  /** Border radius (px) applied to the inset clip-path corners; 0 omits rounding. */
  radius?: number;
  /** Set false when the tablist is closed/unmounted so re-opening snaps cleanly without animating from an old position. */
  enabled?: boolean;
  /** Optional changing value (e.g. badge counts) that affects tab width without changing activeKey. */
  layoutKey?: string | number;
}

/**
 * Tracks an active tab's bounds inside a relative container using GPU-composited `clip-path: inset(...)`.
 * Uses a stable container callback ref and cached per-key tab ref callbacks so portals measure cleanly without ref churn.
 */
export function useTabIndicator<T extends HTMLElement = HTMLDivElement>({
  activeKey,
  radius = 0,
  enabled = true,
  layoutKey,
}: TabIndicatorOptions) {
  const [containerEl, setContainerEl] = useState<T | null>(null);
  const tabRefs = useRef<Map<string, HTMLElement>>(new Map());
  const callbacksRef = useRef<Map<string, (el: HTMLElement | null) => void>>(new Map());
  const wasMeasuredRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const [clipPath, setClipPath] = useState<string | null>(null);
  const [underlineClipPath, setUnderlineClipPath] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const containerRef = useCallback((el: T | null) => {
    setContainerEl((prev) => (prev === el ? prev : el));
  }, []);

  const registerTab = useCallback((key: string) => {
    let cb = callbacksRef.current.get(key);
    if (!cb) {
      cb = (el: HTMLElement | null) => {
        if (el) {
          tabRefs.current.set(key, el);
        } else {
          tabRefs.current.delete(key);
        }
      };
      callbacksRef.current.set(key, cb);
    }
    return cb;
  }, []);

  const measure = useCallback(() => {
    const activeEl = tabRefs.current.get(activeKey);
    if (!enabled || !containerEl || !activeEl || containerEl.clientWidth === 0 || activeEl.offsetWidth === 0) {
      return false;
    }

    const top = Math.max(0, activeEl.offsetTop);
    const left = Math.max(0, activeEl.offsetLeft);
    const right = Math.max(0, containerEl.clientWidth - (activeEl.offsetLeft + activeEl.offsetWidth));
    const bottom = Math.max(0, containerEl.clientHeight - (activeEl.offsetTop + activeEl.offsetHeight));

    const roundPart = radius > 0 ? ` round ${radius}px` : '';
    const nextClip = `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px${roundPart})`;
    const nextUnderline = `inset(0px ${right.toFixed(1)}px 0px ${left.toFixed(1)}px)`;

    setClipPath((prev) => (prev === nextClip ? prev : nextClip));
    setUnderlineClipPath((prev) => (prev === nextUnderline ? prev : nextUnderline));
    return true;
  }, [activeKey, containerEl, enabled, radius]);

  const syncRef = useRef<() => void>(() => {});

  syncRef.current = () => {
    const ok = measure();
    if (ok && !wasMeasuredRef.current) {
      wasMeasuredRef.current = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        setReady(true);
        rafRef.current = null;
      });
    } else if (!ok) {
      wasMeasuredRef.current = false;
      setReady(false);
    }
  };

  useLayoutEffect(() => {
    if (!enabled || !containerEl) {
      wasMeasuredRef.current = false;
      setReady(false);
      setClipPath(null);
      setUnderlineClipPath(null);
      return;
    }

    syncRef.current();

    const ro = new ResizeObserver(() => syncRef.current());
    ro.observe(containerEl);
    tabRefs.current.forEach((el) => ro.observe(el));

    return () => {
      ro.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [containerEl, enabled, layoutKey]);

  useLayoutEffect(() => {
    if (!enabled || !containerEl) return;
    syncRef.current();
  }, [activeKey, measure, enabled, containerEl]);

  return { containerRef, registerTab, clipPath, underlineClipPath, ready };
}
