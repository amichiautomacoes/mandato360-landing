"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { Icon } from "@/components/ui/Icon";
import { ResponsiveImage } from "@/components/ui/ResponsiveImage";
import { useCoverflow } from "@/hooks/useCoverflow";
import { assetUrl } from "@/lib/assets";
import { coverflowMask, coverflowPose, hiddenPose, HIDDEN_MASK } from "@/lib/coverflow";
import { isHorizontalGesture, isPlainClick, keyDestination, relativeIndex, slideAnnouncement } from "@/lib/gallery-navigation";
import type { GallerySlide, ModuleGallery } from "@/types/content";

import { GalleryCaption } from "./GalleryCaption";
import { useLightbox } from "./LightboxProvider";

type DesktopCarouselProps = Readonly<{ gallery: ModuleGallery; moduleId: string }>;
type Gesture = { id: number; x: number; y: number; dragging: boolean };

export function DesktopCarousel({ gallery, moduleId }: DesktopCarouselProps) {
  const {
    active, previous, width, enabled, busy, animating,
    trackRef, figures, masks, mirrors, mirrorMasks,
    navigate, advance, base: getBase, isBusy,
  } = useCoverflow(gallery.slides);
  const lightbox = useLightbox();
  const gesture = useRef<Gesture | null>(null);
  const ignoreClickUntil = useRef(0);
  const [dragging, setDragging] = useState(false);
  const trackId = `carrossel-${moduleId}`;
  const total = gallery.slides.length;

  const cancelGesture = () => {
    if (gesture.current?.dragging) ignoreClickUntil.current = performance.now() + 400;
    gesture.current = null;
    setDragging(false);
  };
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled || isBusy() || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  };
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    if (!start.dragging && isHorizontalGesture(event.clientX - start.x, event.clientY - start.y, 10)) {
      start.dragging = true;
      setDragging(true);
      if (event.pointerType !== "touch") event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const swipe = isHorizontalGesture(dx, dy);
    if (start.dragging || swipe) ignoreClickUntil.current = performance.now() + 400;
    gesture.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (swipe) advance(dx < 0 ? 1 : -1);
  };

  const renderSlide = (slide: GallerySlide, index: number, mirror = false) => {
    const hiddenMirror = mirror && index === active;
    const side = mirror ? -1 : relativeIndex(index, active, total);
    const offscreen = hiddenMirror || Math.abs(side) > 1;
    let style: CSSProperties | undefined;
    if (enabled) {
      const zIndex = offscreen ? 0 : mirror ? 1 : animating ? (index === active ? 4 : index === previous ? 3 : 0) : side ? 1 : 3;
      style = { ...(hiddenMirror ? hiddenPose() : coverflowPose(side, width)), zIndex, pointerEvents: offscreen || (mirror && busy) ? "none" : "auto" };
    }
    return (
      <figure
        key={`${mirror ? "mirror" : "slide"}-${slide.image.path}`}
        ref={(element) => {
          const refs = mirror ? mirrors : figures;
          if (element) refs.current.set(index, element); else refs.current.delete(index);
        }}
        className="carrossel-slide"
        data-slide={mirror ? undefined : ""}
        data-title={slide.title}
        data-description={slide.description ?? ""}
        data-pos={enabled ? (hiddenMirror ? "oculto" : String(side)) : undefined}
        role={mirror ? "presentation" : "group"}
        aria-roledescription={mirror ? undefined : gallery.slide_role}
        aria-label={mirror ? undefined : `${index + 1} ${gallery.of} ${total}: ${slide.title}`}
        aria-hidden={mirror || enabled ? mirror || side !== 0 : undefined}
        style={style}
      >
        <div
          ref={(element) => {
            const refs = mirror ? mirrorMasks : masks;
            if (element) refs.current.set(index, element); else refs.current.delete(index);
          }}
          className="carrossel-revelacao"
          style={enabled ? { clipPath: hiddenMirror ? HIDDEN_MASK : coverflowMask(side) } : undefined}
        >
          <a
            className="carrossel-ampliar"
            href={assetUrl(slide.image.path)}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            data-ampliar=""
            tabIndex={mirror || (enabled && side !== 0) ? -1 : 0}
            aria-haspopup={!mirror && lightbox.supported ? "dialog" : undefined}
            aria-label={`${gallery.expand}: ${slide.title}`}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              if (mirror || isBusy() || (enabled && index !== active)) {
                event.preventDefault();
                if (!isBusy()) navigate(index, mirror ? -1 : 0);
              } else if (lightbox.open(slide, event.currentTarget)) event.preventDefault();
            }}
          >
            <ResponsiveImage image={mirror ? { ...slide.image, alt: "" } : slide.image} sizes="(max-width: 820px) 0px, (max-width: 1200px) calc(84vw - 6rem), 920px" />
            <span className="carrossel-sinal-ampliar" aria-hidden="true"><Icon name="zoom-in" size={18} /></span>
          </a>
        </div>
        <figcaption className="somente-leitores">{slide.title}{slide.description ? `. ${slide.description}` : ""}</figcaption>
      </figure>
    );
  };

  return (
    <div
      className={`carrossel-dashboard carrossel-desktop${enabled ? " carrossel-pronto" : ""}${animating ? " carrossel-animando" : ""}${dragging ? " carrossel-arrastando" : ""}`}
      data-carrossel="" data-of={gallery.of} role="region" aria-roledescription={gallery.role} aria-label={gallery.label} aria-busy={busy || undefined} tabIndex={0}
      onKeyDown={(event) => {
        if (!enabled || event.altKey || event.ctrlKey || event.metaKey) return;
        const base = getBase();
        const destination = keyDestination(event.key, base, total);
        if (destination === null) return;
        event.preventDefault();
        if (event.target instanceof Element && event.target.closest("[data-ampliar]")) event.currentTarget.focus({ preventScroll: true });
        navigate(destination, Math.sign(destination - base));
      }}
    >
      <GalleryCaption slides={gallery.slides} activeIndex={active} visible={enabled} />
      <div className="carrossel-imagens">
        <div
          ref={trackRef} id={trackId} className="carrossel-palco"
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelGesture}
          onLostPointerCapture={(event) => { if (event.target === event.currentTarget) cancelGesture(); }}
          onDragStart={(event) => event.preventDefault()}
          onClickCapture={(event) => {
            if (performance.now() < ignoreClickUntil.current) { event.preventDefault(); event.stopPropagation(); }
          }}
        >
          {gallery.slides.map((slide, index) => renderSlide(slide, index))}
          {enabled && total === 2 && gallery.slides.map((slide, index) => renderSlide(slide, index, true))}
        </div>
        <div className="carrossel-controles" data-carrossel-controles="" hidden={!enabled}>
          <button className="carrossel-seta carrossel-anterior" type="button" data-gallery-previous="" aria-controls={trackId} aria-label={gallery.previous} onClick={() => advance(-1)}><Icon name="chevron-left" size={22} /></button>
          <button className="carrossel-seta carrossel-proxima" type="button" data-gallery-next="" aria-controls={trackId} aria-label={gallery.next} onClick={() => advance(1)}><Icon name="chevron-right" size={22} /></button>
        </div>
      </div>
      <p className="somente-leitores" data-carrossel-status="" role="status" aria-live="polite" aria-atomic="true">{enabled ? slideAnnouncement(gallery.slides[active], active, total, gallery.of) : ""}</p>
    </div>
  );
}
