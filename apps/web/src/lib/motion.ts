import { useEffect, useRef, useState } from 'react';

/**
 * Motion helpers from DESIGN.md section 5.5.
 *
 * Every animation here has a reduced-motion path: the value arrives instantly and
 * only opacity changes. No helper loops, and none delays access to information.
 */

/** True when the person asked for reduced motion. Defaults to false in tests. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * A figure that rolls to its new value when the number changes.
 *
 * The count runs once on change, not on mount, so a first load never draws
 * attention to arithmetic. Reduced motion shows the final value immediately.
 */
export function useCountUp(value: number, duration = 420): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    const from = fromRef.current;
    if (from === value) return;

    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (value - from) * eased);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = value;
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      fromRef.current = value;
    };
  }, [value, duration, reduced]);

  return reduced ? value : Math.round(display);
}

/**
 * Flags an element for one highlight pass when `key` changes after the first
 * render. Used to mark a queue row that changed during a silent refresh.
 */
export function useRowChangeHighlight(key: string | number): boolean {
  const previous = useRef(key);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (previous.current !== key) {
      previous.current = key;
      setChanged(true);
      const timer = window.setTimeout(() => setChanged(false), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [key]);

  return changed;
}

/** Staggered first-load reveal. Applies once per mount, not per update. */
export function useRevealOnce(): boolean {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return revealed;
}
