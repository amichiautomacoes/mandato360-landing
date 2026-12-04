"use client";

import { useEffect, useRef, useState } from "react";

import { connectHeroVideo, INITIAL_VIDEO_STATE } from "@/lib/hero-video-session";
import type { HeroVideo } from "@/types/content";
import { useClientReady } from "./useMediaQuery";

export function useHeroVideo(video: HeroVideo | undefined) {
  const clientReady = useClientReady();
  const videoRef = useRef<HTMLVideoElement>(null);
  const session = useRef<ReturnType<typeof connectHeroVideo> | null>(null);
  const [state, setState] = useState(INITIAL_VIDEO_STATE);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !video) return;
    const playback = connectHeroVideo({
      element, video, page: document,
      mobile: window.matchMedia("(max-width: 820px)"),
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)"),
      publish: setState,
    });
    session.current = playback;
    return () => { session.current = null; playback.dispose(); };
  }, [video]);

  return { videoRef, ...state, available: clientReady && state.available, toggle: () => session.current?.toggle() };
}
