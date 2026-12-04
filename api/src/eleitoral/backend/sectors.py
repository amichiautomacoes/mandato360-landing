"""Sector diagnostics and distinct TSE neighborhood counts."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .dna import _diagnostic_city_frame
from shapely.geometry import mapping
from .geography import load_complete_municipality_sectors, load_crosswalk_geometry, load_geo_layer


def sector_neighborhoods(crosswalk: pd.DataFrame, lookup: pd.DataFrame) -> pd.DataFrame:
    """One label per sector; conflicting exact matches remain explicit."""
    rows = crosswalk.rename(columns={
        "id_unidade": "setor", "ibge_codigo_bairro_do_ponto": "codigo_bairro_ibge",
        "ibge_bairro_do_ponto": "nome_bairro_ibge",
    }).copy()
    rows["setor"] = pd.to_numeric(rows["setor"], errors="coerce").astype("Int64").astype("string")
    official = lookup.rename(columns={"cd_setor_censitario": "setor"}).copy()
    official["setor"] = official["setor"].astype("string")
    rows = pd.concat([rows, official], ignore_index=True)
    for field in ("codigo_bairro_ibge", "nome_bairro_ibge"):
        rows[field] = rows[field].astype("string").str.strip()
        rows[field] = rows[field].mask(rows[field].isin(["", "<NA>", "nan", "None"]))
    rows = rows.dropna(subset=["setor", "nome_bairro_ibge"])
    return rows.groupby("setor", as_index=False).agg(
        codigo_bairro_ibge=("codigo_bairro_ibge", lambda x: " / ".join(sorted(set(x.dropna())))),
        nome_bairro_ibge=("nome_bairro_ibge", lambda x: " / ".join(sorted(set(x.dropna())))),
    )


def sector_scores(data: pd.DataFrame | None, label: str) -> pd.DataFrame:
    if data is None or data.empty:
        return pd.DataFrame()
    data = data.copy()
    if label != "ELEITOR IDEAL":
        data = data.loc[data["cluster_strategy_label"].eq(label)].copy()
    if data.empty:
        return pd.DataFrame()
    # Reuse the same relative classification at sector resolution. Reference
    # population repeats per cluster, so the classifier retains it once.
    data["cd_ibge_municipio_setor"] = data["cd_setor_censitario"].astype("string")
    data["cobertura_dados_completa"] = data["dados_completos_09a"]
    return _diagnostic_city_frame(data).rename(columns={"codigo_ibge": "setor"})


def sector_map_frame(sectors: pd.DataFrame, scores: pd.DataFrame) -> pd.DataFrame:
    frame = sectors[["code_tract"]].rename(columns={"code_tract": "setor"}).copy()
    frame["setor"] = frame["setor"].astype("string")
    if scores.empty:
        frame["_has_diagnostic"] = False
        frame["classe_expansao"] = "CINZA"
        for field in ("votos_base", "oportunidade_demografica", "similaridade"):
            frame[field] = np.nan
    else:
        frame = frame.merge(scores, on="setor", how="left", validate="one_to_one", indicator="_diagnostic_match")
        frame["_has_diagnostic"] = frame["_diagnostic_match"].eq("both")
        frame = frame.drop(columns="_diagnostic_match")
        frame["classe_expansao"] = frame["classe_expansao"].fillna("CINZA")
    return frame


def neighborhood_counts(frame: pd.DataFrame, links: pd.DataFrame) -> pd.Series:
    """Count distinct TSE neighborhoods linked to displayed sectors per class."""
    linked = links[["id_unidade", "cd_bairro"]].dropna().drop_duplicates().copy()
    linked["cd_bairro"] = linked["cd_bairro"].astype("string").str.strip()
    linked = linked.loc[linked["cd_bairro"].ne("")]
    linked = linked.merge(frame[["setor", "classe_expansao"]], left_on="id_unidade", right_on="setor", validate="many_to_one")
    return linked.groupby("classe_expansao")["cd_bairro"].nunique()


def municipal_potential_frame(sectors: pd.DataFrame, scores: pd.DataFrame, links: pd.DataFrame) -> pd.DataFrame:
    """Keep the complete mesh neutral wherever no TSE crosswalk relation exists."""
    related = links.dropna(subset=["cd_bairro", "id_unidade", "geometry"])
    related = related.loc[related["cd_bairro"].astype("string").str.strip().ne("")]
    if not scores.empty:
        scores = scores.loc[scores["setor"].isin(related["id_unidade"])]
    return sector_map_frame(sectors, scores)


def municipal_opportunities(code: str, diagnostic: pd.DataFrame | None, profile: str):
    sectors = load_complete_municipality_sectors(code).drop_duplicates("code_tract").copy()
    if sectors.empty:
        return "missing_mesh", None
    scores = sector_scores(diagnostic, profile)
    links = load_crosswalk_geometry("setor")
    links = links.loc[links["cd_ibge_municipio"].eq(code)].dropna(subset=["id_unidade"])
    # The official mesh supplies coverage. Linked sectors retain the
    # crosswalk geometry; all other sectors keep their IBGE geometry.
    geometry_by_sector = links.dropna(subset=["geometry"]).drop_duplicates("id_unidade").set_index("id_unidade")["geometry"]
    sectors["code_tract"] = sectors["code_tract"].astype("string")
    sectors["geometry"] = sectors.apply(lambda row: geometry_by_sector.get(row["code_tract"], row["geometry"]), axis=1)
    municipalities = load_geo_layer("municipio")
    municipality = municipalities.loc[municipalities["code_muni"].astype("string").eq(code), "geometry"]
    if municipality.empty:
        return "missing_boundary", None
    boundary = municipality.iloc[0]
    sectors["geometry"] = sectors["geometry"].map(lambda shape: shape.intersection(boundary) if shape is not None else None)
    sectors = sectors.dropna(subset=["geometry"])
    sectors = sectors.loc[sectors["geometry"].map(lambda shape: not shape.is_empty)]
    frame = municipal_potential_frame(sectors, scores, links)
    counts = neighborhood_counts(frame, links)
    geojson = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"id": str(row.code_tract)}, "geometry": mapping(row.geometry)}
        for row in sectors.itertuples(index=False) if row.geometry is not None and not row.geometry.is_empty
    ]}
    return None, (frame, links, counts, geojson, boundary, not scores.empty)
