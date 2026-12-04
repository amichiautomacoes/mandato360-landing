"""Descriptive comparison of Census population and candidate ICP profiles."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

import numpy as np
import pandas as pd
from shapely.geometry import mapping


AGE_CATEGORIES = (
    "16_ou_17_anos", "18_a_24_anos", "25_a_34_anos",
    "35_a_44_anos", "45_a_59_anos", "60_anos_ou_mais",
)


@dataclass(frozen=True)
class Profile:
    key: str
    label: str
    categories: dict[str, str]
    percentages: dict[str, float]


def _slug(value: object) -> str:
    value = unicodedata.normalize("NFKD", str(value or "").casefold())
    value = "".join(char for char in value if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", "_", value).strip("_")


def profile_options(general: pd.DataFrame | None, clusters: pd.DataFrame | None) -> list[Profile]:
    """Keep cluster IDs distinct even when their strategy labels repeat."""
    options: list[Profile] = []
    for frame, is_cluster in ((general, False), (clusters, True)):
        if frame is None or frame.empty or not {"dimensao", "categoria_icp", "pct_icp_categoria"}.issubset(frame):
            continue
        if is_cluster:
            groups = frame.loc[frame["perfil_eleitor"].notna()].groupby("perfil_eleitor", sort=True)
        else:
            groups = [(None, frame)]
        for identifier, group in groups:
            rows = group.drop_duplicates("dimensao").set_index("dimensao")
            categories = {str(dimension): _slug(row["categoria_icp"]) for dimension, row in rows.iterrows()}
            percentages = {
                str(dimension): float(pd.to_numeric(row["pct_icp_categoria"], errors="coerce"))
                for dimension, row in rows.iterrows()
            }
            if is_cluster:
                cluster_id = str(int(float(identifier)))
                strategy = str(group["cluster_strategy_label"].dropna().iloc[0]).strip().title()
                persona = str(group["persona_executiva"].dropna().iloc[0]).strip()
                label = f"{strategy} · Cluster {cluster_id} · {persona}"
                key = f"cluster_{cluster_id}"
            else:
                label, key = "Eleitor ideal · ICP geral", "geral"
            options.append(Profile(key, label, categories, percentages))
    return options


def population_by_area(gender: pd.DataFrame | None, age: pd.DataFrame | None) -> pd.DataFrame:
    """One row per weighted area with separate, count-based denominators."""
    if gender is None or age is None or gender.empty or age.empty:
        return pd.DataFrame()
    gender_columns = ["populacao_genero_feminino", "populacao_genero_masculino"]
    age_columns = [f"populacao_idade_{category}" for category in AGE_CATEGORIES]
    required_gender = {"cd_area_ponderada", *gender_columns}
    required_age = {"cd_area_ponderada", *age_columns}
    if not required_gender.issubset(gender) or not required_age.issubset(age):
        return pd.DataFrame()
    left = gender[["cd_area_ponderada", *gender_columns]].drop_duplicates("cd_area_ponderada").copy()
    right = age[["cd_area_ponderada", *age_columns]].drop_duplicates("cd_area_ponderada").copy()
    left["area"] = left["cd_area_ponderada"].astype("string").str.zfill(10)
    right["area"] = right["cd_area_ponderada"].astype("string").str.zfill(10)
    frame = left.drop(columns="cd_area_ponderada").merge(
        right.drop(columns="cd_area_ponderada"), on="area", how="inner", validate="one_to_one"
    )
    for column in [*gender_columns, *age_columns]:
        frame[column] = pd.to_numeric(frame[column], errors="coerce").clip(lower=0)
    frame["municipio"] = frame["area"].str[:7]
    return frame


def area_neighborhoods(crosswalk: pd.DataFrame, municipality_code: str) -> pd.Series:
    """Return reference TSE neighborhoods per weighted area, without reallocating population."""
    required = {"cd_ibge_municipio", "id_unidade", "nm_bairro", "id_bairro_tse"}
    if crosswalk is None or crosswalk.empty or not required.issubset(crosswalk):
        return pd.Series(dtype="string")
    rows = crosswalk.copy()
    rows["municipio"] = pd.to_numeric(rows["cd_ibge_municipio"], errors="coerce").astype("Int64").astype("string")
    rows = rows.loc[rows["municipio"].eq(str(municipality_code))]
    rows["area"] = pd.to_numeric(rows["id_unidade"], errors="coerce").astype("Int64").astype("string").str.zfill(10)
    rows["bairro"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
    rows = rows.loc[rows["area"].notna() & rows["area"].str.startswith(str(municipality_code))]
    rows = rows.loc[rows["bairro"].ne("")].drop_duplicates(["area", "id_bairro_tse"])
    return rows.groupby("area")["bairro"].apply(lambda names: ", ".join(dict.fromkeys(names))).astype("string")


def _similarity(local: pd.Series, reference: float) -> pd.Series:
    if not np.isfinite(reference) or reference <= 0 or reference > 100:
        return pd.Series(np.nan, index=local.index)
    return (np.minimum(local, reference) / np.maximum(local, reference) * 100).where(local.notna())


def alignment(frame: pd.DataFrame, profile: Profile, *, by_municipality: bool) -> pd.DataFrame:
    """Compare independent gender/age shares; never multiply marginal shares."""
    if frame.empty:
        return pd.DataFrame()
    key = "municipio" if by_municipality else "area"
    count_columns = [column for column in frame if column.startswith("populacao_genero_") or column.startswith("populacao_idade_")]
    result = frame.groupby(key, as_index=False)[count_columns].sum(min_count=1) if by_municipality else frame[[key, *count_columns]].copy()
    result["populacao"] = result[["populacao_genero_feminino", "populacao_genero_masculino"]].sum(axis=1, min_count=2)
    dimensions = []
    for dimension in ("genero", "idade"):
        category = profile.categories.get(dimension, "")
        column = f"populacao_{dimension}_{category}"
        denominator_columns = (
            ["populacao_genero_feminino", "populacao_genero_masculino"]
            if dimension == "genero" else [f"populacao_idade_{item}" for item in AGE_CATEGORIES]
        )
        denominator = result[denominator_columns].sum(axis=1, min_count=len(denominator_columns))
        local_column = f"local_{dimension}"
        score_column = f"score_{dimension}"
        if category == "nao_informado" or column not in result:
            result[local_column] = np.nan
            result[score_column] = np.nan
            continue
        result[local_column] = (result[column] / denominator * 100).where(denominator.gt(0))
        result[score_column] = _similarity(result[local_column], profile.percentages.get(dimension, np.nan))
        dimensions.append(score_column)
    result["dimensoes"] = result[["score_genero", "score_idade"]].notna().sum(axis=1)
    result["alinhamento"] = result[["score_genero", "score_idade"]].mean(axis=1)
    result.loc[result["dimensoes"].eq(0), "alinhamento"] = np.nan
    return result


def weighted_area_geojson(areas: pd.DataFrame) -> dict:
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"id": str(row.code_weighting)},
         "geometry": mapping(row.geometry.simplify(0.0001, preserve_topology=True))}
        for row in areas.itertuples(index=False)
        if row.geometry is not None and not row.geometry.is_empty
    ]}
