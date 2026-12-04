"""Demographic distributions and municipal ICP expansion calculations."""
from __future__ import annotations

import re
import unicodedata

import numpy as np
import pandas as pd

from .dna_profile import _territorial_rows, _weighted_dominant, _demographic_percent


def _code(value: object) -> str:
    raw = str(value).strip()
    return raw if raw and raw.lower() != "nan" else ""


def _name(value: object) -> str:
    normalized = unicodedata.normalize("NFKD", str(value or "").casefold())
    return re.sub(r"\s+", " ", "".join(c for c in normalized if not unicodedata.combining(c))).strip()


def _municipalities(votes: pd.DataFrame | None) -> list[tuple[str, str]]:
    if votes is None or votes.empty or "nm_municipio" not in votes:
        return []
    names = votes[["nm_municipio"]].copy()
    names["code"] = votes["cd_municipio"].map(_code) if "cd_municipio" in votes else ""
    names["nm_municipio"] = names["nm_municipio"].fillna("").astype(str).str.strip()
    names = names[names["nm_municipio"].ne("")].drop_duplicates()
    return sorted([(row.code, row.nm_municipio) for row in names.itertuples(index=False)], key=lambda item: item[1].casefold())


def _filter_municipality(df: pd.DataFrame, code: str, name: str) -> pd.DataFrame:
    if not name:
        return df
    if code and "cd_municipio" in df:
        matched = df.loc[df["cd_municipio"].map(_code).eq(code)]
        if not matched.empty:
            return matched.copy()
    if "nm_municipio" in df:
        return df.loc[df["nm_municipio"].map(_name).eq(_name(name))].copy()
    return df.iloc[:0].copy()


def _distribution(df: pd.DataFrame, prefix: str) -> pd.DataFrame:
    # Stage 02 files can contain both municipality and neighborhood rows. Keep
    # one level so each municipality's votes are not counted twice.
    if "nivel_territorial" in df:
        levels = df["nivel_territorial"].astype(str).str.strip().str.casefold()
        municipal = df.loc[levels.eq("municipio")]
        if not municipal.empty:
            df = municipal
        else:
            neighborhoods = df.loc[levels.eq("bairro")]
            if not neighborhoods.empty:
                df = neighborhoods
    columns = [column for column in df if column.startswith(prefix)]
    if not columns:
        return pd.DataFrame(columns=["categoria", "percentual"])
    weight_col = "QT_VOTOS_TOTAL" if "QT_VOTOS_TOTAL" in df else "qt_votos"
    weights = pd.to_numeric(df[weight_col], errors="coerce").fillna(0).clip(lower=0) if weight_col in df else pd.Series(1.0, index=df.index)
    values = []
    for column in columns:
        percentages = pd.to_numeric(df[column], errors="coerce")
        valid = percentages.between(0, 100)
        if not valid.any():
            continue
        valid_weights = weights.loc[valid]
        average = (
            float((percentages.loc[valid] * valid_weights).sum() / valid_weights.sum())
            if valid_weights.sum() > 0 else float(percentages.loc[valid].mean())
        )
        if average > 0:
            values.append((column.removeprefix(prefix).replace("_", " ").capitalize(), average))
    result = pd.DataFrame(values, columns=["categoria", "percentual"])
    return result.sort_values("percentual", ascending=False) if not result.empty else result


def _votes_in_scope(votes: pd.DataFrame | None, code: str, name: str) -> float | None:
    if votes is None or votes.empty or "qt_votos" not in votes:
        return None
    frame = _filter_municipality(votes, code, name)
    return float(pd.to_numeric(frame["qt_votos"], errors="coerce").fillna(0).sum())


def _canonical(value: object) -> str:
    text = unicodedata.normalize("NFKD", str(value or "").casefold())
    text = "".join(char for char in text if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _area_codes(values: pd.Series) -> pd.Series:
    return values.astype("string")


def _municipality_codes(values: pd.Series) -> pd.Series:
    digits = _area_codes(values).str[:7]
    return digits.where(digits.str.len().eq(7))


def _census_area_profiles(
    gender: pd.DataFrame | None,
    age: pd.DataFrame | None,
    schooling: pd.DataFrame | None,
) -> pd.DataFrame:
    rows: list[pd.DataFrame] = []
    for dimension, frame, prefix, excluded in (
        ("genero", gender, "populacao_genero_", {"nao_informado"}),
        ("idade", age, "populacao_idade_", {"invalido"}),
    ):
        if frame is None or frame.empty or "cd_area_ponderada" not in frame:
            continue
        areas = _area_codes(frame["cd_area_ponderada"])
        total_col = "populacao_total_ibge"
        total = pd.to_numeric(frame.get(total_col, pd.Series(0, index=frame.index)), errors="coerce").fillna(0)
        category_columns = [column for column in frame if column.startswith(prefix)]
        counts = []
        for column in category_columns:
            category = column.removeprefix(prefix)
            if category in excluded:
                continue
            counts.append(pd.DataFrame({
                "area": areas,
                "dimensao": dimension,
                "categoria": category.replace("_", " "),
                "contagem": pd.to_numeric(frame[column], errors="coerce").fillna(0),
                "populacao_total": total,
            }))
        if counts:
            local = pd.concat(counts, ignore_index=True)
            local = local.groupby(["area", "dimensao", "categoria"], as_index=False).agg(
                contagem=("contagem", "sum"), populacao_total=("populacao_total", "max")
            )
            local["pct_populacao_categoria"] = np.where(
                local["populacao_total"].gt(0), local["contagem"] / local["populacao_total"] * 100, np.nan
            )
            rows.append(local[["area", "dimensao", "categoria", "pct_populacao_categoria", "populacao_total"]])

    if schooling is not None and not schooling.empty and {"cd_area_ponderada", "categoria", "pct_populacao_categoria"}.issubset(schooling.columns):
        education = schooling.copy()
        if "indicador" in education:
            education = education[education["indicador"].map(_canonical).eq("nivel instrucao")]
        if "faixa_etaria" in education:
            education = education[education["faixa_etaria"].map(_canonical).eq("25 anos ou mais")]
        education["area"] = _area_codes(education["cd_area_ponderada"])
        education["categoria"] = education["categoria"].astype(str).str.replace("_", " ", regex=False)
        education["dimensao"] = "escolaridade"
        education["pct_populacao_categoria"] = pd.to_numeric(education["pct_populacao_categoria"], errors="coerce")

        age_totals = None
        if age is not None and not age.empty and "cd_area_ponderada" in age:
            age_columns = [
                "populacao_idade_25_a_34_anos",
                "populacao_idade_35_a_44_anos",
                "populacao_idade_45_a_59_anos",
                "populacao_idade_60_anos_ou_mais",
            ]
            available = [column for column in age_columns if column in age]
            if available:
                age_totals = age[["cd_area_ponderada", *available]].copy()
                age_totals["area"] = _area_codes(age_totals["cd_area_ponderada"])
                age_totals["populacao_total"] = age_totals[available].apply(
                    pd.to_numeric, errors="coerce"
                ).fillna(0).sum(axis=1)
                age_totals = age_totals.groupby("area", as_index=False)["populacao_total"].sum()
        if age_totals is not None:
            education = education.merge(age_totals, on="area", how="left")
        else:
            education["populacao_total"] = np.nan
        rows.append(education[["area", "dimensao", "categoria", "pct_populacao_categoria", "populacao_total"]])

    if not rows:
        return pd.DataFrame(columns=["area", "dimensao", "categoria_key", "pct_populacao_categoria", "populacao_total"])
    result = pd.concat(rows, ignore_index=True)
    result["categoria_key"] = result["categoria"].map(_canonical).str.replace(" ", "_", regex=False)
    result["codigo_ibge"] = _municipality_codes(result["area"])
    return result.dropna(subset=["codigo_ibge", "pct_populacao_categoria"])


def _potential_profiles(potential: pd.DataFrame, selected_profile: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    if potential is None or potential.empty:
        return pd.DataFrame(), pd.DataFrame()
    data = potential.copy()
    if selected_profile == "ELEITOR IDEAL":
        data = data[data["tipo_icp"].astype(str).str.strip().eq("icp_geral")]
        data["profile_key"] = "geral"
    else:
        data = data[
            data["tipo_icp"].astype(str).str.strip().eq("icp_cluster")
            & data["cluster_strategy_label"].fillna("").astype(str).str.strip().eq(selected_profile)
        ]
        data["profile_key"] = data["perfil_eleitor"].astype(str)
    if data.empty:
        return pd.DataFrame(), pd.DataFrame()

    data["area"] = _area_codes(data["cd_area_ponderada"])
    data["dimensao"] = data["dimensao"].astype(str).str.strip().str.casefold()
    data["categoria_key"] = data["categoria_icp"].astype(str).map(_canonical).str.replace(" ", "_", regex=False)
    data["pct_icp_categoria"] = pd.to_numeric(data["pct_icp_categoria"], errors="coerce")
    data["diferenca_pontos_percentuais"] = pd.to_numeric(data["diferenca_pontos_percentuais"], errors="coerce")
    data["populacao_total"] = pd.to_numeric(data["populacao_total"], errors="coerce")
    data["votos_candidato"] = pd.to_numeric(data["votos_candidato"], errors="coerce").fillna(0)
    data["qt_votos_territorio"] = pd.to_numeric(data["qt_votos_territorio"], errors="coerce").fillna(0)

    profile_weights = data.drop_duplicates(["area", "profile_key", "dimensao"])
    profile_weights = profile_weights.groupby(["profile_key", "dimensao"], as_index=False)["votos_candidato"].sum()
    denominator = profile_weights.groupby("dimensao")["votos_candidato"].transform("sum")
    profile_weights["peso_perfil"] = np.where(
        denominator.gt(0), profile_weights["votos_candidato"] / denominator,
        1.0 / profile_weights.groupby("dimensao")["profile_key"].transform("count"),
    )
    profiles = data.groupby(["profile_key", "dimensao", "categoria_key"], as_index=False).agg(
        pct_icp_categoria=("pct_icp_categoria", "mean"),
    ).merge(profile_weights[["profile_key", "dimensao", "peso_perfil"]], on=["profile_key", "dimensao"], how="left")

    direct = data[[
        "area", "profile_key", "dimensao", "categoria_key", "diferenca_pontos_percentuais", "populacao_total"
    ]].dropna(subset=["area", "diferenca_pontos_percentuais"])
    direct = direct.groupby(["area", "profile_key", "dimensao", "categoria_key"], as_index=False).agg(
        diferenca_precalculada=("diferenca_pontos_percentuais", "mean"),
        populacao_total_precalculada=("populacao_total", "mean"),
    )
    return profiles, direct


def _expansion_city_frame(
    general_potential: pd.DataFrame,
    selected_potential: pd.DataFrame,
    selected_profile: str,
    census_values: pd.DataFrame,
    *, by_area: bool = False,
) -> pd.DataFrame:
    profiles, direct = _potential_profiles(selected_potential, selected_profile)
    if profiles.empty or census_values.empty:
        return pd.DataFrame()

    comparison = census_values.merge(profiles, on=["dimensao", "categoria_key"], how="inner")
    comparison = comparison.merge(direct, on=["area", "profile_key", "dimensao", "categoria_key"], how="left")
    comparison["diff"] = comparison["diferenca_precalculada"].where(
        comparison["diferenca_precalculada"].notna(),
        comparison["pct_icp_categoria"] - comparison["pct_populacao_categoria"],
    )
    comparison["pop_total"] = comparison["populacao_total_precalculada"].where(
        comparison["populacao_total_precalculada"].gt(0), comparison["populacao_total"]
    )
    comparison["peso_perfil"] = pd.to_numeric(comparison["peso_perfil"], errors="coerce").fillna(0)
    comparison["peso_pop"] = comparison["pop_total"].fillna(0).clip(lower=0) * comparison["peso_perfil"]
    comparison["oportunidade_area"] = (
        (-comparison["diff"]).clip(lower=0) / 100 * comparison["pop_total"].fillna(0)
    )
    comparison["oportunidade_ponderada"] = comparison["oportunidade_area"] * comparison["peso_perfil"]
    comparison["gap_ponderado"] = comparison["diff"].abs() * comparison["peso_pop"]

    area_dimension = comparison.groupby(["area", "codigo_ibge", "dimensao"], as_index=False).agg(
        peso=("peso_perfil", "sum"),
        oportunidade=("oportunidade_ponderada", "sum"),
        gap_ponderado=("gap_ponderado", "sum"),
        peso_pop=("peso_pop", "sum"),
    )
    area_dimension["oportunidade"] = np.where(
        area_dimension["peso"].gt(0), area_dimension["oportunidade"] / area_dimension["peso"], 0
    )
    area_dimension["gap_medio"] = np.where(
        area_dimension["peso_pop"].gt(0), area_dimension["gap_ponderado"] / area_dimension["peso_pop"], np.nan
    )
    territory_key = "area" if by_area else "codigo_ibge"
    municipal_dimension = area_dimension.groupby([territory_key, "dimensao"], as_index=False).agg(
        oportunidade=("oportunidade", "sum"),
        gap_ponderado=("gap_ponderado", "sum"),
        peso_pop=("peso_pop", "sum"),
    )
    municipal_dimension["gap_medio"] = np.where(
        municipal_dimension["peso_pop"].gt(0),
        municipal_dimension["gap_ponderado"] / municipal_dimension["peso_pop"],
        np.nan,
    )
    municipalities = municipal_dimension.groupby(territory_key, as_index=False).agg(
        oportunidade_demografica=("oportunidade", "mean"),
        diferenca_media_absoluta=("gap_medio", "mean"),
        dimensoes_com_dados=("dimensao", "nunique"),
    )
    municipalities["similaridade"] = (100 - municipalities["diferenca_media_absoluta"]).clip(0, 100)

    base = general_potential.copy()
    if not base.empty and {"cd_area_ponderada", "qt_votos_territorio"}.issubset(base.columns):
        base["area"] = _area_codes(base["cd_area_ponderada"])
        base["codigo_ibge"] = _municipality_codes(base["area"])
        base["qt_votos_territorio"] = pd.to_numeric(base["qt_votos_territorio"], errors="coerce").fillna(0)
        base = base.drop_duplicates("area")
        votes = base.groupby(territory_key, as_index=False)["qt_votos_territorio"].sum().rename(
            columns={"qt_votos_territorio": "votos_base"}
        )
        municipalities = votes.merge(municipalities, on=territory_key, how="outer")
    else:
        municipalities["votos_base"] = 0.0
    municipalities["votos_base"] = municipalities["votos_base"].fillna(0.0)
    valid = municipalities[municipalities["dimensoes_com_dados"].eq(3)].copy()
    if valid.empty:
        positive_votes = municipalities.loc[municipalities["votos_base"].gt(0), "votos_base"]
        threshold = float(positive_votes.quantile(0.75)) if not positive_votes.empty else np.inf
        municipalities["classe_expansao"] = np.where(
            municipalities["votos_base"].ge(threshold) & municipalities["votos_base"].gt(0), "AZUL", "CINZA"
        )
        return municipalities
    positive_votes = municipalities.loc[municipalities["votos_base"].gt(0), "votos_base"]
    vote_threshold = float(positive_votes.quantile(0.75)) if not positive_votes.empty else np.inf
    positive_opportunity = valid.loc[valid["oportunidade_demografica"].gt(0), "oportunidade_demografica"]
    opportunity_threshold = float(positive_opportunity.quantile(0.75)) if not positive_opportunity.empty else np.inf
    similarity_low = float(valid["similaridade"].quantile(0.25))
    similarity_mid = float(valid["similaridade"].median())

    classes = []
    for row in municipalities.itertuples(index=False):
        if row.votos_base >= vote_threshold and row.votos_base > 0:
            classes.append("AZUL")
        elif row.dimensoes_com_dados != 3:
            classes.append("CINZA")
        elif row.similaridade < similarity_low or row.oportunidade_demografica <= 0:
            classes.append("CINZA")
        elif row.oportunidade_demografica >= opportunity_threshold and row.similaridade >= similarity_mid:
            classes.append("VERDE")
        elif row.oportunidade_demografica > 0:
            classes.append("AMARELO")
        else:
            classes.append("CINZA")
    municipalities["classe_expansao"] = classes
    return municipalities


def _diagnostic_city_frame(data: pd.DataFrame, clusters: pd.DataFrame | None = None, label: str = "ELEITOR IDEAL") -> pd.DataFrame:
    """Read stage09b without treating partial sector coverage as municipal totals."""
    if data is None or data.empty:
        return pd.DataFrame()
    data = data.copy()
    if label != "ELEITOR IDEAL":
        if clusters is None or "cluster_strategy_label" not in clusters:
            return pd.DataFrame()
        identifiers = pd.to_numeric(clusters.loc[clusters["cluster_strategy_label"].eq(label), "perfil_eleitor"], errors="coerce").dropna().unique()
        data = data.loc[data["perfil_eleitor"].isin(identifiers)]
    if data.empty:
        return pd.DataFrame()
    data["codigo_ibge"] = data["cd_ibge_municipio_setor"].astype("string")
    # Missing estimates remain missing, even when known partial counts exist.
    data["complete"] = data["cobertura_dados_completa"].fillna(False)
    frame = data.groupby("codigo_ibge", as_index=False).agg(
        votos_base=("votos_obtidos_2026", lambda x: x.sum(min_count=len(x))),
        oportunidade_demografica=("populacao_estimada_icp", lambda x: x.sum(min_count=len(x))),
        reference=("populacao_total_referencia", "first"),
        complete=("complete", "all"),
    )
    frame["similaridade"] = frame["oportunidade_demografica"] / frame["reference"] * 100
    frame["diferenca_media_absoluta"] = np.nan
    frame["dimensoes_com_dados"] = frame["complete"].astype(int)
    frame["classe_expansao"] = "CINZA"
    valid = frame.loc[frame["complete"] & frame["similaridade"].between(0, 100) & frame["reference"].gt(0)]
    if not valid.empty:
        votes = valid.loc[valid["votos_base"].gt(0), "votos_base"].quantile(.75)
        potential = valid.loc[valid["oportunidade_demografica"].gt(0), "oportunidade_demografica"].quantile(.75)
        adherence = valid["similaridade"].median()
        colors = pd.Series("CINZA", index=valid.index)
        colors.loc[valid["oportunidade_demografica"].gt(0)] = "AMARELO"
        colors.loc[valid["oportunidade_demografica"].ge(potential) & valid["similaridade"].ge(adherence) & valid["oportunidade_demografica"].gt(0)] = "VERDE"
        colors.loc[valid["votos_base"].gt(0) & valid["votos_base"].ge(votes)] = "AZUL"
        frame.loc[valid.index, "classe_expansao"] = colors
    return frame


def _first_value(df: pd.DataFrame, column: str, fallback: str = "Nao informado") -> str:
    if df is None or df.empty or column not in df.columns:
        return fallback
    values = df[column].dropna()
    if values.empty:
        return fallback
    value = values.iloc[0]
    if isinstance(value, float) and pd.isna(value):
        return fallback
    text = str(value).strip()
    return text or fallback


def _cluster_profiles(clusters_df: pd.DataFrame | None) -> list[dict]:
    if clusters_df is None or clusters_df.empty:
        return []
    df = _territorial_rows(clusters_df)
    if df.empty or not {"perfil_eleitor", "votos_candidato"}.issubset(df.columns):
        return []
    df["votos_candidato"] = pd.to_numeric(df["votos_candidato"], errors="coerce").fillna(0)
    totals = pd.to_numeric(df.get("total_votos_candidato", pd.Series(dtype=float)), errors="coerce").dropna()
    total = float(totals.iloc[0]) if not totals.empty else float(df["votos_candidato"].sum())
    fallback = df["votos_candidato"] / total * 100 if total > 0 else pd.Series(0.0, index=df.index)
    df["share"] = fallback
    profiles = []
    for profile, group in df.groupby("perfil_eleitor", sort=True):
        demographics = []
        for label, column in [("Gênero", "genero_principal"), ("Faixa etária", "idade_principal"), ("Escolaridade", "escolaridade_principal"), ("Estado civil", "estado_civil_principal")]:
            category, _ = _weighted_dominant(group, column)
            demographics.append((label, category, _demographic_percent(group, column, category)))
        profiles.append({"id": str(profile), "classification": _first_value(group, "cluster_strategy_label").strip().upper(),
                         "persona": _first_value(group, "persona_executiva"),
                         "reason": _first_value(group, "cluster_strategy_reason", "Recomendação estratégica não informada."),
                         "votes": float(group["votos_candidato"].sum()), "share": float(group["share"].sum()),
                         "demographics": demographics})
    return profiles


def regional_scope(frame: pd.DataFrame | None, allowed_names: set[str] | None, allowed_codes: set[str]) -> pd.DataFrame | None:
    if frame is None or allowed_names is None:
        return frame
    mask = pd.Series(False, index=frame.index)
    if "nm_municipio" in frame:
        mask |= frame["nm_municipio"].map(_name).isin(allowed_names)
    if "cd_municipio" in frame:
        mask |= frame["cd_municipio"].map(_code).isin(allowed_codes)
    return frame.loc[mask].copy()
