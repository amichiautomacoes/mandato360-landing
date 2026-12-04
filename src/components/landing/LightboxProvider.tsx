"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { useClientReady } from "@/hooks/useMediaQuery";
import type { GallerySlide, LandingContent } from "@/types/content";
import type { LightboxSelection } from "@/types/interactions";

import { ImageLightbox } from "./ImageLightbox";

type LightboxContextValue = Readonly<{
  supported: boolean;
  open: (slide: GallerySlide, trigger: HTMLElement) => boolean;
}>;

const LightboxContext = createContext<LightboxContextValue>({ supported: false, open: () => false });

type LightboxProviderProps = Readonly<{ children: ReactNode; labels: LandingContent["lightbox"] }>;

export function LightboxProvider({ children, labels }: LightboxProviderProps) {
  const ready = useClientReady();
  const supported = ready && typeof HTMLDialogElement !== "undefined" && typeof HTMLDialogElement.prototype.showModal === "function";
  const [selection, setSelection] = useState<LightboxSelection | null>(null);
  const token = useRef(0);
  const open = useCallback((slide: GallerySlide, trigger: HTMLElement) => {
    if (typeof HTMLDialogElement === "undefined" || typeof HTMLDialogElement.prototype.showModal !== "function") return false;
    setSelection({ slide, trigger, token: ++token.current });
    return true;
  }, []);
  const close = useCallback(() => setSelection(null), []);
  const value = useMemo(() => ({ supported, open }), [supported, open]);
  return (
    <LightboxContext.Provider value={value}>
      {children}
      <ImageLightbox labels={labels} selection={selection} onClose={close} />
    </LightboxContext.Provider>
  );
}

export function useLightbox() {
  return useContext(LightboxContext);
}
