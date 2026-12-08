type SourceFeature = { properties: { id: string }; geometry: { type: string } };
type BoundGeometry = { coordinates?: unknown[]; geometries?: BoundGeometry[] };

// Add the GeoJSON envelope and stable feature IDs without changing any IBGE coordinate,
// interior ring, island, or geometry collection supplied by the API.
export function mapFeatureCollection<F extends SourceFeature>(geo: { features: F[] }) {
  return {
    type: "FeatureCollection" as const,
    features: geo.features.map((feature) => ({ ...feature, type: "Feature" as const, id: feature.properties.id })),
  };
}

export function mapBounds(geometries: BoundGeometry[]): [[number, number], [number, number]] | null {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  function coordinates(value: unknown): void {
    if (!Array.isArray(value)) return;
    const [longitude, latitude] = value;
    if (typeof longitude === "number" && typeof latitude === "number") {
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return;
      west = Math.min(west, longitude);
      east = Math.max(east, longitude);
      south = Math.min(south, latitude);
      north = Math.max(north, latitude);
    } else value.forEach(coordinates);
  }
  function visit(geometry: BoundGeometry): void {
    coordinates(geometry.coordinates);
    geometry.geometries?.forEach(visit);
  }
  geometries.forEach(visit);
  return Number.isFinite(west) ? [[west, south], [east, north]] : null;
}
