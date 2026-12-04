"""Historic comparisons and projection at neighborhood resolution."""
from __future__ import annotations

import pandas as pd
from shapely.geometry import mapping

from .belo_horizonte import _bh_sector_keys, bh_neighborhood_votes, load_bh_neighborhood_mesh
from .dna import _diagnostic_city_frame
from .geography import (attach_crosswalk_units, load_crosswalk_geometry, load_municipality_sectors,
                        load_sector_ibge_crosswalk, load_sector_neighborhood_lookup)
from .sectors import sector_scores, sector_neighborhoods
from .spatial import _municipality_geometry, _numeric_code_strings, dominant_tse_rows


def neighborhood_projection(source: pd.DataFrame, code: str, diagnostic: pd.DataFrame | None):
    scores = sector_scores(diagnostic, "ELEITOR IDEAL")
    if scores.empty:
        return None
    rows = source.loc[_numeric_code_strings(source["cd_ibge_municipio"]).eq(code)].copy()
    if code == "3106200":
        try:
            lookup = load_sector_neighborhood_lookup()
        except FileNotFoundError:
            lookup = pd.DataFrame(columns=["cd_setor_censitario", "codigo_bairro_ibge", "nome_bairro_ibge"])
        neighborhoods = sector_neighborhoods(load_sector_ibge_crosswalk(), lookup)
        official = _bh_sector_keys()
        # The compact lookup is optional; the full official sector table
        # supplies exact neighborhood codes when the compact index is absent.
        neighborhoods = pd.concat([official, neighborhoods[['setor','codigo_bairro_ibge']]], ignore_index=True).drop_duplicates()
        neighborhoods = neighborhoods.loc[~neighborhoods['setor'].duplicated(keep=False)]
        linked = scores.merge(neighborhoods, on="setor", how="inner", validate="one_to_one")
        linked = linked.loc[linked["codigo_bairro_ibge"].str.fullmatch(r"\d+", na=False) & linked["codigo_bairro_ibge"].str.startswith(code, na=False)]
        if linked.empty:
            return None
        grouped = linked.groupby("codigo_bairro_ibge", as_index=False).agg(
            votos_obtidos_2026=("votos_base", lambda x: x.sum(min_count=len(x))),
            populacao_estimada_icp=("oportunidade_demografica", lambda x: x.sum(min_count=len(x))),
            populacao_total_referencia=("reference", lambda x: x.sum(min_count=len(x))),
            cobertura_dados_completa=("complete", "all"),
        ).rename(columns={"codigo_bairro_ibge": "cd_ibge_municipio_setor"})
        scores = _diagnostic_city_frame(grouped).rename(columns={"codigo_ibge": "setor"})
        mesh = load_bh_neighborhood_mesh().rename(columns={"id": "setor"})
        official, _ = bh_neighborhood_votes(mesh.rename(columns={'setor': 'id'}), source)
        names = official.set_index('id')['name']
        source_codes = "cd_ibge_bairro"
    else:
        mesh = load_municipality_sectors(code).rename(columns={"code_tract": "setor"})
        links = load_crosswalk_geometry("setor")
        links = links.loc[links["cd_ibge_municipio"].eq(code)].dropna(subset=["cd_bairro", "id_unidade", "geometry"])
        scores = scores.loc[scores["setor"].isin(links["id_unidade"])]
        boundary = _municipality_geometry(code)
        if boundary is not None:
            mesh["geometry"] = mesh["geometry"].map(lambda shape: shape.intersection(boundary) if shape is not None else None)
        source_codes = "cd_setor_censitario"
        rows = attach_crosswalk_units(rows, "setor", code)
        winner_rows = dominant_tse_rows(rows)
        names = winner_rows.groupby('_code').apply(lambda group: ' / '.join(dict.fromkeys(str(row.nm_bairro) + ' (' + str(row.cd_bairro) + ')' for row in group.itertuples())), include_groups=False) if not winner_rows.empty else pd.Series(dtype=str)
    if mesh.empty:
        return None
    mesh['setor'] = _numeric_code_strings(mesh['setor'])
    frame = mesh[['setor']].drop_duplicates().merge(scores, on='setor', how='left', validate='one_to_one')
    frame['classe_expansao'] = frame['classe_expansao'].fillna('CINZA')
    frame['name'] = frame['setor'].map(names).fillna('Sem bairro TSE vinculado no arquivo do candidato')
    if code == "3106200":
        rows['_code'] = _numeric_code_strings(rows[source_codes])
    votes = rows.groupby('_code')['qt_votos'].agg(lambda x: pd.to_numeric(x, errors='coerce').sum(min_count=1))
    frame['votes'] = frame['setor'].map(votes)
    geojson = {'type':'FeatureCollection','features':[
        {'type':'Feature','properties':{'id':str(row.setor)},'geometry':mapping(row.geometry)} for row in mesh.itertuples() if row.geometry is not None and not row.geometry.is_empty]}
    return frame, geojson, _municipality_geometry(code)


def neighborhood_history(source: pd.DataFrame, code: str, year: str):
    rows = source.loc[_numeric_code_strings(source["cd_ibge_municipio"]).eq(code)].copy()
    kind = "bairro" if code == "3106200" else "setor"
    if kind == "bairro":
        rows["_code"] = _numeric_code_strings(rows["cd_ibge_bairro"])
    else:
        rows = attach_crosswalk_units(rows, kind, code)
    historic_col = f"qt_votos_candidato_bairro_{year}"
    diff_col = f"diff_market_share_bairro_pp_vs_{year}"
    rows["_past"] = pd.to_numeric(rows[historic_col], errors="coerce")
    rows["_current"] = pd.to_numeric(rows["qt_votos"], errors="coerce")
    rows["_diff"] = pd.to_numeric(rows.get(diff_col, pd.Series(index=rows.index, dtype=float)), errors="coerce")
    rows["_weight"] = pd.to_numeric(rows.get(f"qt_votos_validos_bairro_{year}", pd.Series(index=rows.index, dtype=float)), errors="coerce")
    # A source difference is not recomputed from unmatched voting places.
    rows["_weight"] = rows["_weight"].where(rows["_weight"].gt(0) & rows["_diff"].notna())
    rows["_weighted_diff"] = rows["_diff"] * rows["_weight"]
    grouped = rows.groupby("_code").agg(
        past=("_past", lambda x: x.sum(min_count=len(x))),
        current=("_current", lambda x: x.sum(min_count=len(x))),
        weighted=("_weighted_diff", lambda x: x.sum(min_count=1)),
        weight=("_weight", lambda x: x.sum(min_count=1)),
    )
    grouped["diff"] = grouped["weighted"] / grouped["weight"]
    details = {}
    detail_rows = dominant_tse_rows(rows, '_past') if kind == 'setor' else rows
    for key, records in detail_rows.groupby("_code"):
        tse = records.groupby(["cd_bairro", "nm_bairro"], dropna=False).agg(past=("_past", lambda x: x.sum(min_count=len(x))), current=("_current", lambda x: x.sum(min_count=len(x))))
        details[key] = tse
    return grouped, details
