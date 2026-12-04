"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { ResponsiveImage } from "@/components/ui/ResponsiveImage";
import { useClientReady } from "@/hooks/useMediaQuery";
import { assetUrl } from "@/lib/assets";
import { isHorizontalGesture, isPlainClick, keyDestination, slideAnnouncement } from "@/lib/gallery-navigation";
import type { ModuleGallery } from "@/types/content";

import { GalleryCaption } from "./GalleryCaption";
import { useLightbox } from "./LightboxProvider";

type MobileCarouselProps = Readonly<{ gallery: ModuleGallery; moduleId: string }>;

export function MobileCarousel({ gallery, moduleId }: MobileCarouselProps) {
  const ready = useClientReady();
  const lightbox = useLightbox();
  const trackRef = useRef<HTMLDivElement>(null);
  const width = useRef(0);
  const activeRef = useRef(0);
  const targetRef = useRef<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const ignoreClickUntil = useRef(0);
  const [active, setActive] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const slides = gallery.mobile.slides;
  const total = slides.length;
  const trackId = `carrossel-mobile-${moduleId}`;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const resize = () => {
      const nextWidth = track.clientWidth;
      if (width.current === nextWidth) return;
      width.current = nextWidth;
      if (!nextWidth) return;
      activeRef.current = Math.max(0, Math.min(total - 1, activeRef.current));
      targetRef.current = null;
      track.scrollTo({ left: activeRef.current * nextWidth, behavior: "instant" });
      setActive(activeRef.current);
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    observer?.observe(track);
    window.addEventListener("resize", resize);
    const frame = requestAnimationFrame(resize);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [total]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setAnnouncement(slideAnnouncement(slides[active], active, total, gallery.of)), 150);
    return () => window.clearTimeout(timer);
  }, [ready, active, slides, total, gallery.of]);

  const navigate = (index: number) => {
    const track = trackRef.current;
    if (!track?.clientWidth || !total) return;
    const next = Math.max(0, Math.min(total - 1, index));
    targetRef.current = next;
    track.scrollTo({ left: next * track.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  const cancelGesture = () => {
    if (gesture.current?.moved) ignoreClickUntil.current = performance.now() + 400;
    gesture.current = null;
  };

  return (
    <div
      className={`carrossel-dashboard carrossel-mobile${ready ? " carrossel-mobile-pronto" : ""}`}
      data-carrossel-mobile="" data-of={gallery.of} role="region" aria-roledescription={gallery.role} aria-label={gallery.label} tabIndex={0}
      onKeyDown={(event) => {
        if (!ready || event.altKey || event.ctrlKey || event.metaKey) return;
        const destination = keyDestination(event.key, targetRef.current ?? activeRef.current, total);
        if (destination === null) return;
        event.preventDefault();
        if (event.target instanceof Element && event.target.closest("[data-ampliar]")) event.currentTarget.focus({ preventScroll: true });
        navigate(destination);
      }}
    >
      <div className="carrossel-mobile-imagens">
        <div
          ref={trackRef} id={trackId} className="carrossel-mobile-faixa" data-mobile-faixa=""
          onScroll={() => {
            const track = trackRef.current;
            if (!track?.clientWidth || track.clientWidth !== width.current) return;
            activeRef.current = Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / track.clientWidth)));
            setActive(activeRef.current);
            if (targetRef.current !== null && Math.abs(track.scrollLeft - targetRef.current * track.clientWidth) < 1) targetRef.current = null;
            ignoreClickUntil.current = performance.now() + 200;
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary) return;
            targetRef.current = null;
            gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          }}
          onPointerMove={(event) => {
            const start = gesture.current;
            if (start?.id === event.pointerId && isHorizontalGesture(event.clientX - start.x, event.clientY - start.y, 10)) start.moved = true;
          }}
          onPointerUp={cancelGesture} onPointerCancel={cancelGesture}
          onClickCapture={(event) => {
            if (performance.now() < ignoreClickUntil.current) { event.preventDefault(); event.stopPropagation(); }
          }}
        >
          {slides.map((slide, index) => (
            <figure key={slide.image.path} className="carrossel-mobile-slide" data-slide="" data-title={slide.title} data-description={slide.description ?? ""} role="group" aria-roledescription={gallery.slide_role} aria-label={`${index + 1} ${gallery.of} ${total}: ${slide.title}`} aria-hidden={ready ? index !== active : undefined}>
              <a
                className="carrossel-ampliar" href={assetUrl(slide.image.path)} target="_blank" rel="noopener noreferrer" data-ampliar=""
                tabIndex={ready && index !== active ? -1 : 0} aria-haspopup={lightbox.supported ? "dialog" : undefined} aria-label={`${gallery.expand}: ${slide.title}`}
                onClick={(event) => { if (isPlainClick(event) && lightbox.open(slide, event.currentTarget)) event.preventDefault(); }}
              >
                <ResponsiveImage image={slide.image} sizes="(max-width: 820px) calc(100vw - 2rem - 4px), 0px" />
                <span className="carrossel-sinal-ampliar" aria-hidden="true"><Icon name="zoom-in" size={18} /></span>
              </a>
              <figcaption className="somente-leitores">{slide.title}{slide.description ? `. ${slide.description}` : ""}</figcaption>
            </figure>
          ))}
        </div>
        <Icon name="chevron-right" size={22} className="carrossel-mobile-gesto" />
        <div className="carrossel-mobile-controles" data-mobile-controles="" hidden={!ready}>
          <button className="carrossel-mobile-seta carrossel-mobile-anterior" type="button" data-mobile-anterior="" aria-controls={trackId} aria-label={gallery.previous} disabled={ready && active === 0} onClick={() => navigate((targetRef.current ?? activeRef.current) - 1)}><Icon name="chevron-left" size={22} /></button>
          <button className="carrossel-mobile-seta carrossel-mobile-proxima" type="button" data-mobile-proxima="" aria-controls={trackId} aria-label={gallery.next} disabled={ready && active >= total - 1} onClick={() => navigate((targetRef.current ?? activeRef.current) + 1)}><Icon name="chevron-right" size={22} /></button>
        </div>
      </div>
      <GalleryCaption slides={slides} mobile activeIndex={active} visible={ready} />
      <p className="somente-leitores" data-mobile-status="" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </div>
  );
}
