"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";

import { TerritoryMap, type TerritoryMapProps } from "./territory-map";
import styles from "./dashboard.module.css";

const InteractiveMap = dynamic(() => import("./raiox-map-view"), {
  ssr: false,
  loading: () => <div className={styles.mapLoading} role="status">Carregando mapa…</div>,
});

class MapBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function RaioxTerritoryMap(props: TerritoryMapProps) {
  return <MapBoundary fallback={<TerritoryMap {...props} />}>
    <InteractiveMap {...props} />
  </MapBoundary>;
}
