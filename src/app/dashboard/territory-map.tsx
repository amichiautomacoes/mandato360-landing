"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useRouter } from "next/navigation";

import type { GeoJSON, Geometry } from "@/lib/dashboard-api";
import { Icon } from "@/components/ui/Icon";

import { chartColors, resolveChartColor } from "./chart-theme";
import { dashboardHref, type Filter } from "./dashboard-state";
import styles from "./dashboard.module.css";

export type MapMark = { color: string; detail: string | string[]; name?: string | null };
export type TerritoryMapProps = {
  label: string;
  geo: GeoJSON;
  marks: Record<string, MapMark>;
  target?: { state: Filter; field: string; anchor?: string };
  selected?: string;
  outline?: Geometry | null;
};

type Area = { id: string; name: string; path: Path2D };
const initialViewport = { zoom: 1, x: 0, y: 0 };

function polygons(geometry: Geometry): Extract<Geometry, { type: "MultiPolygon" }>["coordinates"] {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  if (geometry.type === "GeometryCollection") return geometry.geometries.flatMap(polygons);
  return [];
}

function projection(geo: GeoJSON, width: number, height: number) {
  let west = Infinity, north = -Infinity, east = -Infinity, south = Infinity;
  for (const { geometry } of geo.features) {
    for (const polygon of polygons(geometry)) {
      for (const ring of polygon) {
        for (const [x, y] of ring) {
          west = Math.min(west, x);
          east = Math.max(east, x);
          south = Math.min(south, y);
          north = Math.max(north, y);
        }
      }
    }
  }

  const longitude = Math.cos((south + north) * Math.PI / 360);
  const mapWidth = (east - west) * longitude;
  const mapHeight = north - south;
  if (!(mapWidth > 0 && mapHeight > 0)) return null;

  const margin = Math.min(width, height) * 0.065;
  const scale = Math.min((width - 2 * margin) / mapWidth, (height - 2 * margin) / mapHeight);
  const left = (width - mapWidth * scale) / 2;
  const top = (height - mapHeight * scale) / 2;

  return (geometry: Geometry) => {
    const path = new Path2D();
    for (const polygon of polygons(geometry)) {
      for (const ring of polygon) {
        for (const [index, [x, y]] of ring.entries()) {
          const pointX = left + (x - west) * longitude * scale;
          const pointY = top + (north - y) * scale;
          if (index === 0) path.moveTo(pointX, pointY);
          else path.lineTo(pointX, pointY);
        }
        path.closePath();
      }
    }
    return path;
  };
}

export function TerritoryMap({ label, geo, marks, target, selected, outline }: TerritoryMapProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const areas = useRef<Area[]>([]);
  const redraw = useRef<() => void>(() => {});
  const viewport = useRef(initialViewport);
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const moved = useRef(false);
  const [zoom, setZoom] = useState(1);
  const [pointed, setPointed] = useState<Area>();
  const router = useRouter();

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;

    function resize() {
      if (!element || !context) return;
      const { width, height } = element.getBoundingClientRect();
      const render = projection(geo, width, height);
      if (!render) return;

      const theme = getComputedStyle(element);
      const defaultFill = resolveChartColor(theme, chartColors.context);
      const border = resolveChartColor(theme, chartColors.border);
      const outlineColor = resolveChartColor(theme, chartColors.outline);
      const fills = new Map(Object.values(marks).map(({ color }) => [color, resolveChartColor(theme, color)]));
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      areas.current = geo.features.map(({ properties, geometry }) => ({
        id: properties.id, name: marks[properties.id]?.name || properties.nome || "Área sem identificação", path: render(geometry),
      }));
      const boundary = outline ? render(outline) : null;
      redraw.current = () => {
        const view = viewport.current;
        context.resetTransform();
        context.clearRect(0, 0, element.width, element.height);
        context.setTransform(view.zoom * ratio, 0, 0, view.zoom * ratio, view.x * ratio, view.y * ratio);

        for (const area of areas.current) {
          const fill = marks[area.id]?.color;
          context.fillStyle = (fill && fills.get(fill)) || defaultFill;
          context.fill(area.path, "evenodd");
          context.lineWidth = 0.8 / view.zoom;
          context.strokeStyle = border;
          context.stroke(area.path);
        }

        if (boundary) {
          context.lineWidth = 2 / view.zoom;
          context.strokeStyle = outlineColor;
          context.stroke(boundary);
        }

        const active = areas.current.find(({ id }) => id === selected);
        if (active) {
          context.lineWidth = 2.8 / view.zoom;
          context.strokeStyle = outlineColor;
          context.stroke(active.path);
        }
      };
      redraw.current();
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [geo, marks, outline, selected]);

  function changeZoom(next: number) {
    const bounds = canvas.current?.getBoundingClientRect();
    if (!bounds) return;
    const current = viewport.current;
    const ratio = next / current.zoom;
    viewport.current = next === 1 ? initialViewport : {
      zoom: next, x: bounds.width / 2 * (1 - ratio) + current.x * ratio, y: bounds.height / 2 * (1 - ratio) + current.y * ratio,
    };
    setZoom(next);
    setPointed(undefined);
    redraw.current();
  }

  function hit(event: PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) {
    const element = event.currentTarget;
    const context = element.getContext("2d");
    const bounds = element.getBoundingClientRect();
    if (!context || !bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * element.width / bounds.width;
    const y = (event.clientY - bounds.top) * element.height / bounds.height;
    return areas.current.find(({ path }) => context.isPointInPath(path, x, y, "evenodd"));
  }

  return (
    <figure className={styles.map}>
      <div className={styles.mapControls} role="group" aria-label="Zoom do mapa">
        <button type="button" aria-label="Ampliar mapa" disabled={zoom >= 8} onClick={() => changeZoom(Math.min(8, zoom * 1.5))}><Icon name="plus" size={18} /></button>
        <button type="button" aria-label="Reduzir mapa" disabled={zoom === 1} onClick={() => changeZoom(Math.max(1, zoom / 1.5))}><Icon name="minus" size={18} /></button>
        <button type="button" aria-label="Centralizar mapa" disabled={zoom === 1} onClick={() => changeZoom(1)}><Icon name="target" size={18} /></button>
      </div>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        data-interactive={Boolean(target)}
        data-zoomed={zoom > 1}
        onPointerDown={(event) => {
          moved.current = false;
          if (viewport.current.zoom <= 1 || event.button !== 0) return;
          gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={() => { gesture.current = null; }}
        onPointerCancel={() => { gesture.current = null; }}
        onPointerMove={(event) => {
          const drag = gesture.current;
          if (!drag || drag.id !== event.pointerId) {
            setPointed(hit(event));
            return;
          }
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          if (!moved.current && Math.hypot(dx, dy) < 4) return;
          moved.current = true;
          const view = viewport.current;
          viewport.current = { ...view, x: view.x + dx, y: view.y + dy };
          gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
          setPointed(undefined);
          redraw.current();
        }}
        onPointerLeave={() => setPointed(undefined)}
        onClick={(event) => {
          if (moved.current) return;
          const area = hit(event);
          if (target && area) {
            const href = dashboardHref({ ...target.state, [target.field]: area.id });
            router.push(target.anchor ? `${href}#${target.anchor}` : href, { scroll: Boolean(target.anchor) });
          } else setPointed(area);
        }}
      />
      {pointed && <div className={styles.mapTooltip}><strong>{pointed.name}</strong>
        {[marks[pointed.id]?.detail ?? "Sem dados"].flat().map((line, index) => <span key={index}>{line}</span>)}
      </div>}
    </figure>
  );
}

export function VoteLegend() {
  return <div className={styles.mapLegend}><span>Menos votos</span><i /><span>Mais votos</span></div>;
}
