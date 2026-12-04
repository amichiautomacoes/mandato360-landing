"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useRouter } from "next/navigation";

import type { GeoJSON, Geometry } from "@/lib/dashboard-api";

import { dashboardHref, type Filter } from "./dashboard-state";
import styles from "./dashboard.module.css";

type Mark = { color: string; detail: string; name?: string | null };
type MapProps = {
  label: string;
  geo: GeoJSON;
  marks: Record<string, Mark>;
  filter?: Filter;
  selected?: string;
  outline?: Geometry | null;
};

type Area = { id: string; name: string; path: Path2D };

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

export function TerritoryMap({ label, geo, marks, filter, selected, outline }: MapProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const areas = useRef<Area[]>([]);
  const [pointed, setPointed] = useState<Area>();
  const router = useRouter();

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;

    function draw() {
      if (!element || !context) return;
      const { width, height } = element.getBoundingClientRect();
      const render = projection(geo, width, height);
      if (!render) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.scale(ratio, ratio);
      areas.current = geo.features.map(({ properties, geometry }) => ({
        id: properties.id, name: properties.nome || marks[properties.id]?.name || "Área sem identificação", path: render(geometry),
      }));

      for (const area of areas.current) {
        context.fillStyle = marks[area.id]?.color ?? "#1f3345";
        context.fill(area.path, "evenodd");
        context.lineWidth = 0.65;
        context.strokeStyle = "#0c1925";
        context.stroke(area.path);
      }

      if (outline) {
        context.lineWidth = 1.6;
        context.strokeStyle = "#adcedd";
        context.stroke(render(outline));
      }

      const active = areas.current.find(({ id }) => id === selected);
      if (active) {
        context.lineWidth = 2;
        context.strokeStyle = "#f6faff";
        context.stroke(active.path);
      }
    }

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [geo, marks, outline, selected]);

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
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        data-interactive={Boolean(filter)}
        onPointerMove={(event) => setPointed(hit(event))}
        onPointerLeave={() => setPointed(undefined)}
        onClick={(event) => {
          const area = hit(event);
          if (filter && area && /^\d{7}$/.test(area.id)) router.push(`${dashboardHref({ ...filter, municipio: area.id })}#municipio`);
          else setPointed(area);
        }}
      />
      {pointed && <div className={styles.mapTooltip}><strong>{pointed.name}</strong><span>{marks[pointed.id]?.detail ?? "Sem dados"}</span></div>}
    </figure>
  );
}

export function VoteLegend() {
  return <div className={styles.mapLegend}><span>Menos votos</span><i /><span>Mais votos</span></div>;
}
