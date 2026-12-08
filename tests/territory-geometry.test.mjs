import assert from "node:assert/strict";
import test from "node:test";
import { mapBounds, mapFeatureCollection } from "../.test-build/app/dashboard/territory-geometry.js";

const outer = [[-48, -21], [-45, -21], [-45, -18], [-48, -18], [-48, -21]];
const hole = [[-47, -20], [-46, -20], [-46, -19], [-47, -19], [-47, -20]];
const island = [[-44, -18], [-43.5, -18], [-43.5, -17.5], [-44, -18]];

test("IBGE: envelope preserves every coordinate, interior ring, island and territorial ID", () => {
  const original = { features: [
    { properties: { id: "3106200", nome: "Belo Horizonte" }, geometry: { type: "Polygon", coordinates: [outer, hole] } },
    { properties: { id: "3100000", nome: null }, geometry: { type: "MultiPolygon", coordinates: [[outer, hole], [island]] } },
  ] };
  const snapshot = JSON.stringify(original);
  const result = mapFeatureCollection(original);
  assert.equal(result.type, "FeatureCollection");
  result.features.forEach((feature, index) => {
    assert.equal(feature.id, original.features[index].properties.id);
    assert.strictEqual(feature.geometry, original.features[index].geometry);
    assert.deepEqual(feature.properties, original.features[index].properties);
  });
  assert.equal(JSON.stringify(original), snapshot);
});

test("IBGE: collections and municipal outline are included in the viewport without clipping islands", () => {
  const geometries = [{ type: "GeometryCollection", geometries: [
    { type: "Polygon", coordinates: [outer, hole] },
    { type: "MultiPolygon", coordinates: [[island]] },
  ] }, { type: "Polygon", coordinates: [[[-49, -22], [-43, -22], [-43, -17], [-49, -22]]] }];
  const collection = mapFeatureCollection({ features: [{ properties: { id: "collection" }, geometry: geometries[0] }] });
  assert.strictEqual(collection.features[0].geometry, geometries[0]);
  assert.deepEqual(mapBounds(geometries), [[-49, -22], [-43, -17]]);
  assert.equal(mapBounds([]), null);
});
