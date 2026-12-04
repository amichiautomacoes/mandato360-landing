"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { assetUrl } from "@/lib/assets";
import { clampZoom, fitImage, MAX_ZOOM, MIN_ZOOM, zoomedLayout } from "@/lib/lightbox-geometry";
import type { LandingContent } from "@/types/content";
import type { LightboxSelection } from "@/types/interactions";

type ImageLightboxProps = Readonly<{
  labels: LandingContent["lightbox"];
  selection: LightboxSelection | null;
  onClose: () => void;
}>;
type View = { token: number; scale: number; ready: boolean; error: boolean; base: ReturnType<typeof fitImage> };
type Pan = { id: number; x: number; y: number; left: number; top: number };

export function ImageLightbox({ labels, selection, onClose }: ImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const anchor = useRef({ x: 0.5, y: 0.5 });
  const pan = useRef<Pan | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [draggingToken, setDraggingToken] = useState<number | null>(null);
  const activeView = selection && view?.token === selection.token ? view : null;
  const ready = activeView?.ready ?? false;
  const error = activeView?.error ?? false;
  const scale = activeView?.scale ?? 1;
  const layout = useMemo(() => activeView?.ready ? zoomedLayout(activeView.base, activeView.scale) : null, [activeView]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const area = areaRef.current;
    const image = imageRef.current;
    if (!dialog || !area || !image) return;
    const root = document.documentElement;
    if (!selection) {
      if (dialog.open) dialog.close();
      root.classList.remove("lightbox-aberto");
      if (origin.current?.isConnected) {
        const trigger = origin.current;
        trigger.focus({ preventScroll: true });
        if (document.activeElement !== trigger) {
          const moduleSection = trigger.closest('[id^="module-"]');
          const visible = Array.from(moduleSection?.querySelectorAll<HTMLElement>("[data-carrossel], [data-carrossel-mobile]") ?? []).find((element) => getComputedStyle(element).display !== "none");
          visible?.focus({ preventScroll: true });
        }
      }
      origin.current = null;
      return;
    }
    const token = selection.token;
    let alive = true;
    let decoded = false;
    origin.current = selection.trigger;
    anchor.current = { x: 0.5, y: 0.5 };
    pan.current = null;
    try { if (!dialog.open) dialog.showModal(); } catch { onClose(); return; }
    root.classList.add("lightbox-aberto");
    closeRef.current?.focus();
    const base = () => fitImage(image.naturalWidth, image.naturalHeight, area.clientWidth, area.clientHeight);
    const resize = () => {
      if (!alive || !decoded) return;
      const next = base();
      anchor.current = { x: 0.5, y: 0.5 };
      setView((value) => {
        if (!value || value.token !== token) return value;
        if (value.base.width === next.width && value.base.height === next.height && value.base.areaWidth === next.areaWidth && value.base.areaHeight === next.areaHeight) return value;
        return { ...value, base: next };
      });
    };
    const decode = async () => {
      try {
        if (typeof image.decode === "function") await image.decode();
        if (!alive) return;
        if (!image.naturalWidth || !image.naturalHeight) throw new Error("Image unavailable");
        decoded = true;
        setView({ token, scale: 1, ready: true, error: false, base: base() });
      } catch {
        if (alive) setView({ token, scale: 1, ready: false, error: true, base: fitImage(1, 1, 1, 1) });
      }
    };
    void decode();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    observer?.observe(area);
    window.addEventListener("resize", resize);
    return () => {
      alive = false;
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      pan.current = null;
      root.classList.remove("lightbox-aberto");
      // Nao fecha aqui: o Strict Mode repete setup/cleanup mantendo o mesmo DOM.
      // O fechamento normal ocorre quando selection se torna null.
    };
  }, [selection, onClose]);

  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!layout || !area) return;
    area.scrollLeft = (layout.screenWidth - layout.width) / 2 + layout.width * anchor.current.x - area.clientWidth / 2;
    area.scrollTop = (layout.screenHeight - layout.height) / 2 + layout.height * anchor.current.y - area.clientHeight / 2;
  }, [layout]);

  const close = () => {
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
  };
  const zoom = (next: number) => {
    const area = areaRef.current;
    if (!ready || !layout || !area || !selection) return;
    const clamped = clampZoom(next);
    anchor.current = clamped === 1 ? { x: 0.5, y: 0.5 } : {
      x: (area.scrollLeft + area.clientWidth / 2 - (layout.screenWidth - layout.width) / 2) / layout.width,
      y: (area.scrollTop + area.clientHeight / 2 - (layout.screenHeight - layout.height) / 2) / layout.height,
    };
    setView((value) => value?.token === selection.token ? { ...value, scale: clamped } : value);
  };
  const cancelPan = () => { pan.current = null; setDraggingToken(null); };

  return (
    <dialog
      ref={dialogRef} id="dashboard-lightbox" className="dashboard-lightbox" aria-labelledby="lightbox-titulo" aria-describedby="lightbox-ajuda"
      data-lightbox="" data-loading={labels.loading} data-error={labels.error} aria-busy={!!selection && !ready && !error}
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }} onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Tab") {
          const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'));
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const current = document.activeElement;
          if (event.shiftKey && (current === first || !focusable.some((element) => element === current))) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && (current === last || !focusable.some((element) => element === current))) { event.preventDefault(); first?.focus(); }
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "+" || event.key === "=") { event.preventDefault(); zoom(scale * 1.5); }
        if (event.key === "-") { event.preventDefault(); zoom(scale / 1.5); }
        if (event.key === "0") { event.preventDefault(); zoom(1); }
      }}
    >
      <header className="lightbox-cabecalho">
        <div className="lightbox-identificacao"><p className="lightbox-rotulo">{labels.label}</p><h2 id="lightbox-titulo" data-lightbox-titulo="">{selection?.slide.title ?? ""}</h2></div>
        <div className="lightbox-ferramentas" role="group" aria-label={labels.zoom_controls}>
          <button type="button" className="lightbox-botao" data-lightbox-diminuir="" aria-label={labels.zoom_out} disabled={!ready || scale <= MIN_ZOOM} onClick={() => zoom(scale / 1.5)}><Icon name="minus" size={20} strokeWidth={1.8} /></button>
          <output className="lightbox-escala" data-lightbox-escala="" aria-live="polite">{Math.round(scale * 100)}%</output>
          <button type="button" className="lightbox-botao" data-lightbox-aumentar="" aria-label={labels.zoom_in} disabled={!ready || scale >= MAX_ZOOM} onClick={() => zoom(scale * 1.5)}><Icon name="plus" size={20} strokeWidth={1.8} /></button>
          <button type="button" className="lightbox-botao lightbox-ajustar" data-lightbox-ajustar="" disabled={!ready || scale === 1} onClick={() => zoom(1)}>{labels.fit}</button>
        </div>
        <button ref={closeRef} type="button" className="lightbox-botao lightbox-fechar" data-lightbox-fechar="" aria-label={labels.close} onClick={close}><Icon name="close" size={22} strokeWidth={1.8} /></button>
      </header>
      <div
        ref={areaRef} className={`lightbox-area${ready && scale > 1 ? " lightbox-com-zoom" : ""}${selection && draggingToken === selection.token ? " lightbox-arrastando" : ""}`}
        data-lightbox-area="" tabIndex={0} aria-label={labels.label}
        onPointerDown={(event) => {
          if (!ready || scale <= 1 || event.pointerType !== "mouse" || event.button !== 0 || !selection) return;
          event.preventDefault();
          pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
          event.currentTarget.setPointerCapture(event.pointerId);
          setDraggingToken(selection.token);
        }}
        onPointerMove={(event) => {
          const start = pan.current;
          if (!start || start.id !== event.pointerId) return;
          event.currentTarget.scrollLeft = start.left - (event.clientX - start.x);
          event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
        }}
        onPointerUp={(event) => {
          cancelPan();
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={cancelPan} onLostPointerCapture={cancelPan}
      >
        <div className="lightbox-tela" data-lightbox-tela="" style={layout ? { width: layout.screenWidth, height: layout.screenHeight } : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- O lightbox precisa do PNG original, com zoom sem recompressao. */}
          <img ref={imageRef} className="lightbox-imagem" data-lightbox-imagem="" src={selection ? assetUrl(selection.slide.image.path) : undefined} alt={selection?.slide.image.alt ?? ""} decoding="async" draggable={false} hidden={!ready} style={layout ? { width: layout.width, height: layout.height } : undefined} />
        </div>
      </div>
      <p className="lightbox-status" data-lightbox-status="" role="status" hidden={!selection || ready}>{selection ? (error ? labels.error : labels.loading) : ""}</p>
      <footer className="lightbox-rodape">
        <p id="lightbox-ajuda"><span className="lightbox-ajuda-desktop">{labels.help}</span><span className="lightbox-ajuda-mobile">{labels.help_mobile}</span></p>
        <a data-lightbox-original="" href={selection ? assetUrl(selection.slide.image.path) : undefined} target="_blank" rel="noopener noreferrer">{labels.open_original}</a>
      </footer>
    </dialog>
  );
}
