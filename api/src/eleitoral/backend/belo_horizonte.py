"""Official neighborhood and census-sector keys for Belo Horizonte."""
from __future__ import annotations

import pandas as pd
from shapely.ops import unary_union

from .cache import cached_data
from .geography import geography_cache_scope, geography_reference_path, _read_geo_parquet
from . import hf_repository as repository
from .spatial import _numeric_code_strings


@cached_data(max_entries=4, scope=geography_cache_scope)
def load_bh_neighborhood_mesh() -> pd.DataFrame:
    env = repository.load_env()
    mesh = _read_geo_parquet(
        geography_reference_path(env, "MG_bairros_CD2022.parquet"),
        columns=["code_muni", "code_neighborhood", "name_neighborhood", "geometry"],
        filters=[("code_muni", "==", "3106200")],
    )
    mesh["id"] = _numeric_code_strings(mesh["code_neighborhood"])
    mesh = mesh.dropna(subset=["id", "geometry"])
    mesh = mesh.loc[mesh["id"].ne("") & mesh["geometry"].map(lambda shape: not shape.is_empty)]
    # Preserve all parts if an official code spans multiple polygon records.
    return mesh.groupby("id", as_index=False).agg(
        geometry=("geometry", lambda shapes: unary_union(list(shapes))),
        reference_name=("name_neighborhood", lambda names: " / ".join(dict.fromkeys(
            str(name).strip() for name in names.dropna() if str(name).strip()
        ))),
    )


@cached_data(max_entries=4, scope=geography_cache_scope)
def _bh_sector_keys() -> pd.DataFrame:
    """Official exact keys; no spatial inference or names from geography."""
    env = repository.load_env()
    path = geography_reference_path(env, 'MG_setores_CD2022.parquet')
    with repository.hf_filesystem(env.get('HF_TOKEN')).open(path, 'rb') as source:
        frame = pd.read_parquet(source, columns=['code_tract','code_neighborhood'], filters=[('code_muni','==','3106200')])
    frame = frame.rename(columns={'code_tract':'setor','code_neighborhood':'codigo_bairro_ibge'})
    for field in ('setor','codigo_bairro_ibge'):
        frame[field] = _numeric_code_strings(frame[field])
    frame = frame.dropna().drop_duplicates()
    return frame.loc[~frame['setor'].duplicated(keep=False)]


def bh_neighborhood_votes(mesh: pd.DataFrame, votes: pd.DataFrame | None) -> tuple[pd.DataFrame, pd.DataFrame]:
    required = {"cd_ibge_municipio", "cd_ibge_bairro", "cd_bairro", "nm_bairro", "qt_votos"}
    if votes is None or not required.issubset(votes.columns):
        raise ValueError("Dados de bairros de BH indisponíveis no arquivo territorial do candidato.")
    rows = votes.loc[_numeric_code_strings(votes["cd_ibge_municipio"]).eq("3106200")].copy()
    rows["id"] = _numeric_code_strings(rows["cd_ibge_bairro"])
    rows = rows.dropna(subset=["id"])
    rows = rows.loc[rows["id"].ne("")]
    rows["qt_votos"] = pd.to_numeric(rows["qt_votos"], errors="coerce")
    rows["nm_bairro"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
    rows["cd_bairro"] = rows["cd_bairro"].fillna("").astype(str).str.strip()
    tse_rows = rows.groupby(["id", "cd_bairro", "nm_bairro"], as_index=False).agg(
        qt_votos=("qt_votos", lambda values: values.sum(min_count=1)),
    )
    grouped = rows.groupby("id", as_index=False).agg(
        votes=("qt_votos", lambda values: values.sum(min_count=1)),
        name=("nm_bairro", lambda values: " / ".join(dict.fromkeys(value for value in values if value))),
    )
    result = mesh.copy().merge(grouped, on="id", how="left", validate="one_to_one", indicator=True)
    without_record = result["_merge"].eq("left_only")
    reference_names = result.get("reference_name", pd.Series("", index=result.index)).fillna("")
    result["name"] = result["name"].fillna("")
    result.loc[result["name"].eq(""), "name"] = reference_names
    result["name"] = result["name"].replace("", "Bairro sem referência disponível")
    result.loc[without_record, "votes"] = 0
    result["has_vote_record"] = ~without_record
    result = result.drop(columns="_merge")
    result.attrs["municipality_vote_total"] = float(rows["qt_votos"].sum())
    result.attrs["unmatched_rows"] = int((~rows["id"].isin(mesh["id"])).sum())
    return result, tse_rows
