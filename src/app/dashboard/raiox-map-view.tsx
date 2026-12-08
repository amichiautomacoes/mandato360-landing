"use client";

import { useMemo, useRef, useState } from "react";
import Map, { Layer, Source, type MapRef, type MapLayerMouseEvent } from "react-map-gl/maplibre";
import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import type { FeatureCollection, Geometry as StandardGeometry } from "geojson";
import { useRouter } from "next/navigation";

import { Icon } from "@/components/ui/Icon";
import { chartColors, resolveChartColor } from "./chart-theme";
import { dashboardHref } from "./dashboard-state";
import { mapBounds, mapFeatureCollection } from "./territory-geometry";
import { TerritoryMap, type TerritoryMapProps } from "./territory-map";
import styles from "./dashboard.module.css";
import "maplibre-gl/dist/maplibre-gl.css";

const emptyStyle: StyleSpecification = { version: 8, sources: {}, layers: [] };
const interactiveLayers = ["territory-fill"];

export default function RaioxMapView(props: TerritoryMapProps) {
  const { label, geo, marks, target, selected, outline } = props;
  const map = useRef<MapRef>(null);
  const container = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [pointed, setPointed] = useState<{ id: string; name: string; x: number; y: number } | null>(null);
  const theme = useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    return {
      context: resolveChartColor(css, chartColors.context),
      border: resolveChartColor(css, chartColors.border),
      outline: resolveChartColor(css, chartColors.highlight),
      colors: Object.fromEntries(Object.entries(marks).map(([id, mark]) => [id, resolveChartColor(css, mark.color)])),
    };
  }, [marks]);
  const source = useMemo(() => {
    const collection = mapFeatureCollection(geo);
    return { ...collection, features: collection.features.map((feature) => ({
      ...feature, properties: { ...feature.properties, fill: theme.colors[feature.id] ?? theme.context },
    })) } as FeatureCollection;
  }, [geo, theme]);
  const bounds = useMemo(() => mapBounds([...geo.features.map(({ geometry }) => geometry), ...(outline ? [outline] : [])]), [geo, outline]);
  const boundary = useMemo(() => outline ? {
    type: "Feature" as const, properties: {}, geometry: outline as StandardGeometry,
  } : null, [outline]);
  const activeId = pointed?.id ?? selected ?? "";
  const activeFilter: ExpressionSpecification = ["==", ["get", "id"], activeId];

  function fit(duration = 0) {
    if (!bounds) return;
    map.current?.fitBounds(bounds, { padding: 30, duration, maxZoom: 14 });
    setZoomed(false);
    setPointed(null);
  }

  function inspect(event: MapLayerMouseEvent) {
    const feature = event.features?.[0];
    if (!feature) { setPointed(null); return; }
    const id = String(feature.properties?.id ?? feature.id ?? "");
    const width = container.current?.clientWidth ?? 300;
    const height = container.current?.clientHeight ?? 300;
    setPointed({ id, name: marks[id]?.name || feature.properties?.nome || "Área sem identificação",
      x: Math.max(12, Math.min(event.point.x + 16, width - Math.min(260, width - 24) - 12)),
      y: Math.max(12, Math.min(event.point.y + 16, height - 142)),
    });
  }

  if (failed || !bounds) return <TerritoryMap {...props} />;

  return <figure className={`${styles.map} ${styles.raioxMap}`} data-map-renderer="maplibre"
    onPointerLeave={(event) => { if (event.pointerType !== "touch") setPointed(null); }}>
    <div ref={container} className={styles.mapViewport} role="img" aria-label={label} data-map-ready={ready} data-zoomed={zoomed}>
      <Map ref={map} mapStyle={emptyStyle} initialViewState={{ bounds, fitBoundsOptions: { padding: 30, maxZoom: 14 } }}
        attributionControl={false} interactiveLayerIds={interactiveLayers} maxZoom={20}
        dragRotate={false} pitchWithRotate={false} touchZoomRotate={{ around: "center" }} touchPitch={false}
        scrollZoom={false} renderWorldCopies={false}
        cursor={pointed ? "pointer" : "grab"}
        onLoad={() => {
          map.current?.getCanvas().setAttribute("aria-hidden", "true");
          map.current?.getMap().touchZoomRotate.disableRotation();
          setReady(true);
        }}
        onError={() => setFailed(true)}
        onResize={() => fit()}
        onZoomStart={() => { setZoomed(true); setPointed(null); }}
        onDragStart={() => { setZoomed(true); setPointed(null); }} onMouseMove={inspect}
        onClick={(event) => {
          inspect(event);
          const id = event.features?.[0]?.properties?.id;
          if (target && id != null) {
            const href = dashboardHref({ ...target.state, [target.field]: String(id) });
            router.push(target.anchor ? `${href}#${target.anchor}` : href, { scroll: Boolean(target.anchor) });
          }
        }}>
        <Source id="ibge-territories" type="geojson" data={source} tolerance={0} maxzoom={22}>
          <Layer id="territory-fill" type="fill" paint={{ "fill-color": ["get", "fill"], "fill-opacity": 0.96 }} />
          <Layer id="territory-borders" type="line" paint={{ "line-color": theme.border, "line-width": 0.8, "line-opacity": 0.9 }} />
          <Layer id="territory-active" type="line" filter={activeFilter} paint={{ "line-color": theme.outline, "line-width": 2 }} />
        </Source>
        {boundary && <Source id="ibge-outline" type="geojson" data={boundary} tolerance={0} maxzoom={22}>
          <Layer id="municipality-outline" type="line" paint={{ "line-color": theme.outline, "line-width": 1.5, "line-opacity": 0.8 }} />
        </Source>}
      </Map>
      {!ready && <div className={styles.mapLoading} role="status">Carregando mapa…</div>}
    </div>
    <div className={styles.mapControls} role="group" aria-label="Zoom do mapa">
      <button type="button" aria-label="Ampliar mapa" disabled={!ready} onClick={() => map.current?.zoomIn({ duration: 0 })}><Icon name="plus" size={18} /></button>
      <button type="button" aria-label="Reduzir mapa" disabled={!ready} onClick={() => map.current?.zoomOut({ duration: 0 })}><Icon name="minus" size={18} /></button>
      <button type="button" aria-label="Centralizar mapa" disabled={!ready || !zoomed} onClick={() => fit()}><Icon name="target" size={18} /></button>
    </div>
    <figcaption className={styles.mapAttribution}>Contornos: IBGE</figcaption>
    {pointed && <div className={`${styles.mapTooltip} ${styles.floatingMapTooltip}`} style={{ left: pointed.x, top: pointed.y }}>
      <strong>{pointed.name}</strong>
      {[marks[pointed.id]?.detail ?? "Sem dados"].flat().map((line, index) => <span key={index}>{line}</span>)}
    </div>}
  </figure>;
}
