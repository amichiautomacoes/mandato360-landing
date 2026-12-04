"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CoverflowSession, INITIAL_COVERFLOW_STATE } from "@/lib/coverflow-session";
import type { GallerySlide } from "@/types/content";

export function useCoverflow(slides: readonly GallerySlide[]) {
  const trackRef = useRef<HTMLDivElement>(null);
  const figures = useRef(new Map<number, HTMLElement>());
  const masks = useRef(new Map<number, HTMLDivElement>());
  const mirrors = useRef(new Map<number, HTMLElement>());
  const mirrorMasks = useRef(new Map<number, HTMLDivElement>());
  const controls = useRef<CoverflowSession | null>(null);
  const [state, setState] = useState(INITIAL_COVERFLOW_STATE);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const session = new CoverflowSession({
      total: slides.length,
      elements: { track, figures: figures.current, masks: masks.current, mirrors: mirrors.current, mirrorMasks: mirrorMasks.current },
      reducedMotion: () => reduced.matches,
      publish: (patch) => setState((value) => ({ ...value, ...patch })),
    });
    controls.current = session;
    const measure = () => session.resize();
    const motion = () => { if (reduced.matches) session.finish(); };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(track);
    window.addEventListener("resize", measure);
    reduced.addEventListener("change", motion);
    const frame = requestAnimationFrame(measure);
    return () => {
      controls.current = null;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", motion);
      session.dispose();
    };
  }, [slides]);

  const navigate = useCallback((index: number, direction = 0) => controls.current?.navigate(index, direction), []);
  const advance = useCallback((step: number) => controls.current?.advance(step), []);
  const base = useCallback(() => controls.current?.base() ?? 0, []);
  const isBusy = useCallback(() => controls.current?.isBusy() ?? false, []);
  return { ...state, trackRef, figures, masks, mirrors, mirrorMasks, navigate, advance, base, isBusy };
}
