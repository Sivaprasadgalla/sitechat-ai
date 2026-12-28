"use client";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

const show = (n: number) => new Intl.NumberFormat("en-IN").format(Math.round(n));

/** Adapted from Magic UI. Counts up on arrival; screen readers get the final number at once. */
export function NumberTicker({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  useEffect(() => {
    if (still || !value) return;
    const run = animate(0, value, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (n) => { if (ref.current) ref.current.textContent = show(n); } });
    return () => { run.stop(); if (ref.current) ref.current.textContent = show(value); };
  }, [value, still]);
  return <><span className="sr-only">{show(value)}</span><span ref={ref} aria-hidden className="tabular-nums">{show(value)}</span></>;
}
