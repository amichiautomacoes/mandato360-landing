"""Municipal meshes and census geometry preparation."""
from __future__ import annotations

import numpy as np
import pandas as pd
from shapely import make_valid, union_all
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.geometry.polygon import orient

from .geography import (
    load_geo_layer,
    load_geo_reference,
    load_municipality_sectors,
    load_sector_neighborhood_lookup,
    load_tse_neighborhood_sector_crosswalk,
)
from shapely.geometry import mapping
from .geography import attach_crosswalk_units


MIN_MUNICIPAL_COVERAGE = 0.95


def mesoregion_options(regions: pd.DataFrame | None) -> list[str]:
    """Return the official Minas Gerais mesoregions used by the filters."""
    if regions is None or regions.empty or "mesorregiao_nome" not in regions.columns:
        return []
    return sorted(
        {
            str(value).strip()
            for value in regions["mesorregiao_nome"].dropna()
            if str(value).strip()
        },
        key=str.casefold,
    )


def municipality_options(mesorregiao: str | None = None) -> list[tuple[str, str]]:
    municipalities = load_geo_layer("municipio")
    rows = municipalities[["code_muni", "name_muni"]].dropna().drop_duplicates("code_muni")
    if mesorregiao and mesorregiao != "Todas":
        _, _, _, regions = load_geo_reference()
        if regions is not None and not regions.empty and {
            "codigo_ibge", "mesorregiao_nome"
        }.issubset(regions.columns):
            selected_codes = regions.loc[
                regions["mesorregiao_nome"].astype(str).str.strip().eq(mesorregiao),
                "codigo_ibge",
            ].astype("string")
            rows = rows.loc[rows["code_muni"].astype("string").isin(selected_codes)]
    return sorted(
        ((str(row.code_muni), str(row.name_muni)) for row in rows.itertuples(index=False)),
        key=lambda item: item[1].casefold(),
    )


def _municipality_geometry(municipality_code: str):
    municipalities = load_geo_layer("municipio")
    municipality_rows = municipalities.loc[
        municipalities["code_muni"].astype("string").eq(str(municipality_code))
    ]
    return municipality_rows.iloc[0]["geometry"] if not municipality_rows.empty else None


def _mesh_covers_municipality(mesh: pd.DataFrame, municipality_geometry) -> bool:
    """Return whether a subdivision mesh represents the whole municipality."""
    if municipality_geometry is None or municipality_geometry.is_empty:
        return True
    geometries = [
        make_valid(geometry) if not geometry.is_valid else geometry
        for geometry in mesh.get("geometry", pd.Series(dtype=object)).dropna()
        if not geometry.is_empty
    ]
    if not geometries:
        return False
    municipality = (
        make_valid(municipality_geometry)
        if not municipality_geometry.is_valid
        else municipality_geometry
    )
    if municipality.is_empty or municipality.area <= 0:
        return False
    covered_area = union_all(geometries).intersection(municipality).area
    return covered_area / municipality.area >= MIN_MUNICIPAL_COVERAGE


def municipality_mesh(municipality_code: str, *, allow_neighborhoods: bool = True) -> tuple[str, pd.DataFrame, str, str]:
    """Select geometry by availability, without joining electoral data."""
    municipality_geometry = _municipality_geometry(municipality_code)
    if allow_neighborhoods:
        neighborhoods = load_geo_layer("bairro")
        neighborhoods = neighborhoods.loc[
            neighborhoods["code_muni"].astype("string").eq(str(municipality_code))
        ]
        if not neighborhoods.empty and _mesh_covers_municipality(neighborhoods, municipality_geometry):
            return "bairro", neighborhoods, "code_neighborhood", "name_neighborhood"

    sectors = load_municipality_sectors(municipality_code)
    return "setor", sectors, "code_tract", "code_tract"


def dominant_tse_rows(rows: pd.DataFrame, vote_column: str = "qt_votos") -> pd.DataFrame:
    """Choose one electoral neighborhood per sector; ties use the TSE code."""
    if rows.empty or "cd_bairro" not in rows:
        return rows.iloc[:0].copy()
    working = rows.copy()
    working["cd_bairro"] = working["cd_bairro"].astype("string").str.strip()
    working = working.loc[working["cd_bairro"].notna() & working["cd_bairro"].ne("")]
    working["_ranking_votes"] = pd.to_numeric(working[vote_column], errors="coerce")
    ranking = working.groupby(["_code", "cd_bairro"], as_index=False)["_ranking_votes"].sum(min_count=1)
    ranking = ranking.sort_values(["_code", "_ranking_votes", "cd_bairro"], ascending=[True, False, True], na_position="last").drop_duplicates("_code")
    return working.drop(columns="_ranking_votes").merge(ranking[["_code", "cd_bairro"]], on=["_code", "cd_bairro"], how="inner", validate="many_to_one")


def _attach_coordinate_matches(rows: pd.DataFrame, mesh: pd.DataFrame) -> pd.DataFrame:
    """Associate rows without a territorial code using their polling coordinates.

    ``stage01b_bairros`` contains a few electoral rows aggregated by bairro where
    the census-sector code is empty or does not belong to the selected mesh.  A
    strict code-only join silently drops those votes.  Coordinates are the only
    non-invented fallback available in that situation, so assign each row to the
    polygon that contains its polling point (or the nearest polygon when a point
    lies exactly on a boundary).
    """
    if rows.empty or not {"nr_latitude", "nr_longitude"}.issubset(rows.columns):
        return rows

    unmatched = rows[rows["_code"].eq("") | ~rows["_code"].isin(mesh["id"])].copy()
    if unmatched.empty:
        return rows

    lat = pd.to_numeric(unmatched["nr_latitude"], errors="coerce")
    lon = pd.to_numeric(unmatched["nr_longitude"], errors="coerce")
    valid = lat.between(-23.5, -14.0) & lon.between(-52.5, -39.0)
    if not valid.any():
        return rows

    geometries = list(mesh["geometry"])
    ids = list(mesh["id"])
    for index in unmatched.index[valid]:
        point = Point(float(lon.loc[index]), float(lat.loc[index]))
        containing = [position for position, geometry in enumerate(geometries) if geometry.covers(point)]
        if containing:
            rows.loc[index, "_code"] = ids[containing[0]]
            continue
        # A polling point can be a few metres outside a simplified polygon.
        nearest = min(range(len(geometries)), key=lambda position: geometries[position].distance(point))
        if geometries[nearest].distance(point) <= 0.002:
            rows.loc[index, "_code"] = ids[nearest]
    return rows


def _boundary_coordinates(geometry) -> tuple[list[float | None], list[float | None]]:
    """Return Plotly-compatible coordinates for a polygon's exterior boundary."""
    if geometry is None or geometry.is_empty:
        return [], []
    boundary = geometry.boundary
    parts = list(boundary.geoms) if hasattr(boundary, "geoms") else [boundary]
    lon: list[float | None] = []
    lat: list[float | None] = []
    for part in parts:
        if not hasattr(part, "coords"):
            continue
        for x, y in part.coords:
            lon.append(float(x))
            lat.append(float(y))
        lon.append(None)
        lat.append(None)
    return lon, lat


def _numeric_code_strings(values: pd.Series) -> pd.Series:
    return (
        pd.to_numeric(values, errors="coerce")
        .round()
        .astype("Int64")
        .astype("string")
    )


def _sector_tse_neighborhood_names(
    mesh: pd.DataFrame, municipality_code: str,
    *, crosswalk: pd.DataFrame | None = None,
) -> pd.Series:
    """Label sectors using only exact crosswalk references in this municipality."""
    empty = pd.Series("", index=mesh.index, dtype="string")
    if crosswalk is None:
        try:
            crosswalk = load_tse_neighborhood_sector_crosswalk()
        except Exception:
            return empty

    required = {"cd_ibge_municipio", "id_unidade", "nm_bairro"}
    if crosswalk.empty or not required.issubset(crosswalk.columns):
        return empty

    rows = crosswalk.copy()
    rows["_municipality_code"] = _numeric_code_strings(rows["cd_ibge_municipio"])
    rows = rows.loc[rows["_municipality_code"].eq(str(municipality_code))].copy()
    if rows.empty:
        return empty

    rows["_sector_code"] = _numeric_code_strings(rows["id_unidade"])
    rows["_tse_name"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
    if "nm_bairro_atribuido" in rows.columns:
        attributed = rows["nm_bairro_atribuido"].fillna("").astype(str).str.strip()
        rows.loc[rows["_tse_name"].eq(""), "_tse_name"] = attributed
    rows = rows.loc[rows["_sector_code"].notna() & rows["_tse_name"].ne("")]
    if rows.empty:
        return empty

    direct_names = rows.groupby("_sector_code")["_tse_name"].apply(
        lambda names: " / ".join(dict.fromkeys(names))
    )
    result = mesh["id"].map(direct_names).fillna("").astype("string")
    return result


def _plotly_polygon_geometry(geometry, municipality_geometry):
    """Clip a sector to the municipality and use Plotly's ring orientation.

    The compact census-sector layer uses counter-clockwise exterior rings. In
    Plotly's geographic projection those rings can be interpreted as the
    polygon complement, painting the area outside the municipality. Clipping
    also removes the small differences between the sector and corrected
    municipal layers.
    """
    if geometry is None or geometry.is_empty:
        return None

    sector = make_valid(geometry) if not geometry.is_valid else geometry
    municipality = (
        make_valid(municipality_geometry)
        if not municipality_geometry.is_valid
        else municipality_geometry
    )
    clipped = sector.intersection(municipality)
    if clipped.is_empty:
        return None

    polygons: list[Polygon] = []

    def collect_polygon_parts(candidate) -> None:
        if isinstance(candidate, Polygon):
            polygons.append(orient(candidate, sign=-1.0))
        elif isinstance(candidate, MultiPolygon) or hasattr(candidate, "geoms"):
            for part in candidate.geoms:
                collect_polygon_parts(part)

    collect_polygon_parts(clipped)
    if not polygons:
        return None
    if len(polygons) == 1:
        return polygons[0]
    return MultiPolygon(polygons)


def prepare_municipal_mesh(
    mesh: pd.DataFrame, municipality_code: str, kind: str,
    code_column: str, label_column: str, municipality_geometry,
    *, candidate_neighborhood_details: bool,
) -> tuple[pd.DataFrame, dict]:
    mesh = mesh.dropna(subset=[code_column, "geometry"]).copy()
    mesh = mesh.loc[mesh["geometry"].map(lambda shape: not shape.is_empty)]
    mesh["id"] = mesh[code_column].astype("string")
    mesh = mesh.loc[mesh["id"].notna() & mesh["id"].ne("")].drop_duplicates("id")
    if mesh.empty:
        return mesh, {}

    # The municipality layer is the invariant geographic frame. The selected
    # neighborhood/weighted-area/sector mesh is only the interior subdivision;
    # its vote coverage must never determine whether the municipal boundary is
    # visible.
    if kind == "setor" and municipality_geometry is not None and not municipality_geometry.is_empty:
        mesh["geometry"] = mesh["geometry"].map(
            lambda geometry: _plotly_polygon_geometry(geometry, municipality_geometry)
        )
        mesh = mesh.dropna(subset=["geometry"])
        mesh = mesh.loc[mesh["geometry"].map(lambda shape: not shape.is_empty)]
        if mesh.empty:
            return mesh, {}

    # Official neighborhood geometry carries its own name. The compact sector
    # geometry does not, so recover the corresponding IBGE neighborhood names
    # from the lightweight sector lookup when it is available.
    mesh["_mesh_name"] = ""
    if label_column in mesh.columns and label_column != code_column:
        mesh["_mesh_name"] = mesh[label_column].fillna("").astype(str).str.strip()
    if kind == "setor" and not candidate_neighborhood_details:
        try:
            lookup = load_sector_neighborhood_lookup()
            if {"cd_setor_censitario", "nome_bairro_ibge"}.issubset(lookup.columns):
                lookup = lookup.copy()
                lookup["_code"] = lookup["cd_setor_censitario"].astype("string")
                lookup["_name"] = lookup["nome_bairro_ibge"].fillna("").astype(str).str.strip()
                lookup = lookup.loc[lookup["_code"].ne("") & lookup["_name"].ne("")]
                names = lookup.groupby("_code")["_name"].apply(
                    lambda values: " / ".join(dict.fromkeys(values))
                )
                mesh["_mesh_name"] = mesh["id"].map(names).fillna(mesh["_mesh_name"])
        except Exception:
            # The map remains usable if the optional reference table is absent.
            pass
    if kind == "setor":
        mesh["_tse_neighborhoods"] = _sector_tse_neighborhood_names(
            mesh, municipality_code
        )

    geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"id": row.id},
                "geometry": mapping(row.geometry.simplify(0.0001, preserve_topology=True)),
            }
            for row in mesh.itertuples(index=False)
        ],
    }

    return mesh, geojson


def municipality_vote_rows(
    votes: pd.DataFrame | None, mesh: pd.DataFrame, kind: str, municipality_code: str,
) -> tuple[pd.DataFrame | None, float]:
    vote_code = {
        "bairro": "cd_ibge_bairro",
        "setor": "cd_setor_censitario",
    }[kind]
    required = {"cd_ibge_municipio", "cd_bairro" if kind == "setor" else vote_code, "nm_bairro", "qt_votos"}
    if votes is None or not required.issubset(votes.columns):
        return None, 0.0
    rows = votes.loc[votes["cd_ibge_municipio"].astype("string").eq(str(municipality_code))].copy()
    if kind == "setor":
        rows = attach_crosswalk_units(rows, kind, municipality_code)
    else:
        rows["_code"] = rows[vote_code].astype("string")
    rows["_name"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
    rows["qt_votos"] = pd.to_numeric(rows["qt_votos"], errors="coerce").fillna(0)
    municipality_vote_total = float(rows["qt_votos"].sum())
    if kind == "bairro":
        rows = _attach_coordinate_matches(rows, mesh)
    rows = rows.loc[rows["_code"].notna() & rows["_code"].ne("")].copy()
    return rows, municipality_vote_total


def polygon_vote_totals(mesh: pd.DataFrame, rows: pd.DataFrame, *, winning_neighborhoods: bool):
    by_neighborhood = rows.groupby(["_code", "_name"], as_index=False)["qt_votos"].sum()
    by_neighborhood["_name"] = by_neighborhood["_name"].replace("", "Bairro não informado")
    by_neighborhood = by_neighborhood.groupby(["_code", "_name"], as_index=False)["qt_votos"].sum()
    totals = by_neighborhood.groupby("_code")["qt_votos"].sum()
    votes_by_polygon = mesh["id"].map(totals).fillna(0)
    matched_rows = rows.loc[rows["_code"].isin(mesh["id"]), "qt_votos"].sum()
    if not np.isclose(votes_by_polygon.sum(), matched_rows):
        raise ValueError("A soma dos votos na malha diverge dos registros eleitorais associados.")
    if winning_neighborhoods:
        winners = dominant_tse_rows(rows)
        by_neighborhood = winners.groupby(["_code", "cd_bairro", "_name"], as_index=False)["qt_votos"].sum()
    return votes_by_polygon, by_neighborhood


def geopolitical_neighborhood_categories(municipality_code: str, categories: pd.DataFrame | None):
    required = {
        "cd_ibge_municipio",
        "cd_ibge_bairro",
        "nm_bairro",
        "categoria_projecao_2028",
    }
    if categories is None or categories.empty or not required.issubset(categories.columns):
        return None

    kind, mesh, code_column, label_column = municipality_mesh(municipality_code)
    if kind != "bairro":
        return None
    mesh = mesh.dropna(subset=[code_column, "geometry"]).copy()
    mesh = mesh.loc[mesh["geometry"].map(lambda shape: not shape.is_empty)]
    mesh["id"] = mesh[code_column].astype("string")
    mesh = mesh.loc[mesh["id"].notna() & mesh["id"].ne("")].drop_duplicates("id")
    if mesh.empty:
        return None

    municipality_geometry = _municipality_geometry(municipality_code)
    mesh["_mesh_name"] = ""
    if label_column in mesh.columns and label_column != code_column:
        mesh["_mesh_name"] = mesh[label_column].fillna("").astype(str).str.strip()

    rows = categories.loc[
        categories["cd_ibge_municipio"].astype("string").eq(str(municipality_code))
    ].copy()
    rows["_code"] = rows["cd_ibge_bairro"].astype("string")
    rows["_name"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
    rows["_category"] = rows["categoria_projecao_2028"].fillna("Demais bairros").astype(str)
    rows = _attach_coordinate_matches(rows, mesh)
    rows = rows.loc[rows["_code"].notna() & rows["_code"].isin(mesh["id"])].copy()
    if rows.empty:
        return None

    category_priority = {
        "Demais bairros": 0,
        "Oportunidade BH": 1,
        "Vulnerável/Ameaçado": 2,
        "Base Crítica (Fortaleza)": 3,
    }
    rows["_priority"] = rows["_category"].map(category_priority).fillna(0)
    rows["_detail"] = rows.get("projection_detail", pd.Series("", index=rows.index)).fillna("")
    detail_by_code = (
        rows.sort_values("_priority").drop_duplicates("_code", keep="last")
        .set_index("_code")["_detail"]
    )
    category_by_code = (
        rows.sort_values("_priority")
        .drop_duplicates("_code", keep="last")
        .set_index("_code")["_category"]
    )
    mesh["_category"] = mesh["id"].map(category_by_code).fillna("Demais bairros")
    mesh["_detail"] = mesh["id"].map(detail_by_code).fillna("Sem comparação demográfica disponível")

    geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"id": row.id},
                "geometry": mapping(row.geometry.simplify(0.0001, preserve_topology=True)),
            }
            for row in mesh.itertuples(index=False)
        ],
    }
    return mesh, geojson, municipality_geometry
