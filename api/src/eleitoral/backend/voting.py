"""Vote totals, comparison periods and concentration of the candidate's vote."""
from __future__ import annotations

import unicodedata

import numpy as np
import pandas as pd

from .dna import _diagnostic_city_frame
from .spatial import _numeric_code_strings


def _normalized_name(value: object) -> str:
    name = unicodedata.normalize("NFKD", str(value or "").strip().upper())
    return " ".join("".join(char for char in name if not unicodedata.combining(char)).split())


def election_votes(source: pd.DataFrame | None, year: str, *, level: str = "municipio") -> pd.DataFrame | None:
    """Adapt votes for cards/drilldown without turning unknown history into zero."""
    if source is None or source.empty:
        return None
    rows = source.copy()
    if "nivel_territorial" in rows:
        levels = rows["nivel_territorial"].astype(str).str.strip().str.casefold()
        rows = rows.loc[levels.eq(level)].copy()
    column = "qt_votos" if year == "2026" else f"qt_votos_candidato_{'bairro_' if level == 'bairro' else ''}{year}"
    if column not in rows:
        return None
    values = pd.to_numeric(rows[column], errors="coerce")
    rows["qt_votos"] = values.where(np.isfinite(values) & values.ge(0))
    return rows if rows["qt_votos"].notna().any() else None


def _codes(values: pd.Series) -> pd.Series:
    return values.astype("string").str.strip().str.replace(r"\.0$", "", regex=True)


def _municipal_reference(municipalities: pd.DataFrame, regions: pd.DataFrame) -> pd.DataFrame:
    reference = municipalities[["codigo_ibge", "nome"]].drop_duplicates("codigo_ibge").copy()
    reference["codigo_ibge"] = _codes(reference["codigo_ibge"])
    region_names = regions[["codigo_ibge", "mesorregiao_nome"]].drop_duplicates("codigo_ibge").copy()
    region_names["codigo_ibge"] = _codes(region_names["codigo_ibge"])
    reference = reference.merge(region_names, on="codigo_ibge", how="left", validate="one_to_one")
    reference["region_id"] = reference["mesorregiao_nome"].map(_normalized_name)
    return reference


def historical_state_frame(source: pd.DataFrame, year: str, kind: str, reference: pd.DataFrame, tse: pd.DataFrame) -> pd.DataFrame:
    rows = election_votes(source, year)
    if rows is None:
        return pd.DataFrame()
    if "cd_ibge_municipio" in rows:
        rows["codigo_ibge"] = _codes(rows["cd_ibge_municipio"])
    elif "cd_municipio" in rows:
        keys = tse[["codigo_tse", "codigo_ibge"]].drop_duplicates().copy()
        keys["codigo_tse"] = _codes(keys["codigo_tse"])
        keys["codigo_ibge"] = _codes(keys["codigo_ibge"])
        rows["codigo_ibge"] = _codes(rows["cd_municipio"]).map(keys.set_index("codigo_tse")["codigo_ibge"])
    else:
        return pd.DataFrame()
    rows = rows.dropna(subset=["codigo_ibge"])
    rows = rows.loc[rows["codigo_ibge"].ne("")].copy()
    if rows.empty:
        return pd.DataFrame()
    rows["past"] = rows["qt_votos"]
    for target, column in (("current", "qt_votos"), ("past_valid", f"qt_votos_validos_{year}"), ("current_valid", "qt_votos_validos_municipio"), ("diff", f"diff_market_share_pp_vs_{year}")):
        values = pd.to_numeric(source.loc[rows.index, column], errors="coerce") if column in source else pd.Series(np.nan, index=rows.index)
        rows[target] = values.where(np.isfinite(values))
    # Municipal records are unique in stage01a. Refuse ambiguous records rather
    # than multiplying municipal denominators or averaging supplied differences.
    if rows["codigo_ibge"].dropna().duplicated().any():
        return pd.DataFrame()
    frame = reference.merge(rows[["codigo_ibge", "past", "current", "past_valid", "current_valid", "diff"]], on="codigo_ibge", how="left", validate="one_to_one")
    frame["diff"] = frame["diff"].where(frame["past"].notna() & frame["current"].notna())
    if kind == "votos_mesorregiao":
        frame = frame.groupby("region_id", as_index=False).agg(
            nome=("mesorregiao_nome", "first"),
            **{column: (column, lambda values: values.sum(min_count=len(values))) for column in ("past", "current", "past_valid", "current_valid")},
        )
        frame["diff"] = (frame["current"] / frame["current_valid"] - frame["past"] / frame["past_valid"]) * 100
        frame["diff"] = frame["diff"].where(frame["past_valid"].gt(0) & frame["current_valid"].gt(0))
        frame["id"] = frame["region_id"]
    else:
        frame["id"] = frame["codigo_ibge"]
    frame["class"] = "Sem comparação"
    frame.loc[frame["diff"].gt(1e-9), "class"] = "Aumento"
    frame.loc[frame["diff"].lt(-1e-9), "class"] = "Queda"
    frame.loc[frame["diff"].abs().le(1e-9), "class"] = "Estabilidade"
    return frame


def projection_state_frame(diagnostic: pd.DataFrame | None, kind: str, reference: pd.DataFrame) -> pd.DataFrame:
    required = {"cd_ibge_municipio_setor", "votos_obtidos_2026", "populacao_estimada_icp", "populacao_total_referencia", "cobertura_dados_completa"}
    if diagnostic is None or not required.issubset(diagnostic.columns):
        return pd.DataFrame()
    scores = _diagnostic_city_frame(diagnostic)
    if scores.empty:
        return pd.DataFrame()
    scores["codigo_ibge"] = _codes(scores["codigo_ibge"])
    if kind == "votos_mesorregiao":
        linked = reference.merge(scores, on="codigo_ibge", how="left", validate="one_to_one")
        linked["complete"] = linked["complete"].fillna(False).astype(bool)
        aggregate = linked.groupby("region_id", as_index=False).agg(
            votos_obtidos_2026=("votos_base", lambda values: values.sum(min_count=len(values))),
            populacao_estimada_icp=("oportunidade_demografica", lambda values: values.sum(min_count=len(values))),
            populacao_total_referencia=("reference", lambda values: values.sum(min_count=len(values))),
            cobertura_dados_completa=("complete", "all"),
        ).rename(columns={"region_id": "cd_ibge_municipio_setor"})
        scores = _diagnostic_city_frame(aggregate)
        units = reference[["region_id", "mesorregiao_nome"]].drop_duplicates("region_id").rename(columns={"region_id": "codigo_ibge", "mesorregiao_nome": "nome"})
    else:
        units = reference[["codigo_ibge", "nome"]]
    frame = units.merge(scores, on="codigo_ibge", how="left", validate="one_to_one")
    frame["id"] = frame["codigo_ibge"]
    frame["class"] = frame["classe_expansao"].fillna("CINZA")
    return frame


def _municipal_votes_frame(df: pd.DataFrame | None) -> pd.DataFrame | None:
    if df is None or df.empty:
        return None
    if "nivel_territorial" in df.columns:
        municipal = df[
            df["nivel_territorial"].astype(str).str.strip().str.lower() == "municipio"
        ].copy()
        if not municipal.empty:
            return municipal
    return df


def _leading_municipality_selection(df: pd.DataFrame | None) -> tuple[str, str]:
    municipal = _municipal_votes_frame(df)
    required = {"cd_ibge_municipio", "qt_votos"}
    if municipal is None or municipal.empty or not required.issubset(municipal.columns):
        return "", ""

    ranking = municipal.copy()
    ranking["_municipality_code"] = (
        ranking["cd_ibge_municipio"]
        .astype("string")
        .str.replace(r"\.0$", "", regex=True)
        .str.strip()
    )
    ranking["qt_votos"] = pd.to_numeric(ranking["qt_votos"], errors="coerce").fillna(0)
    ranking = ranking.loc[ranking["_municipality_code"].notna() & ranking["_municipality_code"].ne("")]
    if ranking.empty:
        return "", ""

    aggregations: dict[str, str] = {"qt_votos": "sum"}
    if "nm_mesorregiao" in ranking.columns:
        aggregations["nm_mesorregiao"] = "first"
    if "nm_municipio" in ranking.columns:
        aggregations["nm_municipio"] = "first"
    ranking = ranking.groupby("_municipality_code", as_index=False).agg(aggregations)
    sort_columns = ["qt_votos"]
    ascending = [False]
    if "nm_municipio" in ranking.columns:
        sort_columns.append("nm_municipio")
        ascending.append(True)
    leader = ranking.sort_values(sort_columns, ascending=ascending).iloc[0]
    mesoregion_value = leader.get("nm_mesorregiao", "")
    mesoregion = "" if pd.isna(mesoregion_value) else str(mesoregion_value).strip()
    return mesoregion, str(leader["_municipality_code"])


def history_rows(source: pd.DataFrame | None, code: str, year: str) -> pd.DataFrame | None:
    column = f"qt_votos_candidato_bairro_{year}"
    if source is None or column not in source or "cd_ibge_municipio" not in source:
        return None
    rows = source.loc[_numeric_code_strings(source["cd_ibge_municipio"]).eq(code)].copy()
    values = pd.to_numeric(rows[column], errors="coerce")
    if not values.notna().any():
        return None
    rows["qt_votos"] = values
    return rows


def _territorial_map_view(df: pd.DataFrame | None, kind: str) -> pd.DataFrame | None:
    if df is None or df.empty or "qt_votos" not in df.columns:
        return df
    if kind != "votos_mesorregiao" or "nm_mesorregiao" not in df.columns:
        return df

    group_cols = ["nm_mesorregiao"]
    optional_cols = [col for col in ("cd_mesorregiao", "nr_mesorregiao") if col in df.columns]
    result = (
        df.assign(qt_votos=pd.to_numeric(df["qt_votos"], errors="coerce").fillna(0))
        .groupby(group_cols, as_index=False)
        .agg({"qt_votos": "sum", **{col: "first" for col in optional_cols}})
    )
    result["nivel_territorial"] = "mesorregiao"
    return result


def _municipal_concentration_frame(df: pd.DataFrame | None) -> pd.DataFrame:
    if df is None or df.empty or not {"nm_municipio", "qt_votos"}.issubset(df.columns):
        return pd.DataFrame()

    result = df.copy()
    if "nivel_territorial" in result.columns:
        municipal = result[
            result["nivel_territorial"].astype(str).str.strip().str.lower().eq("municipio")
        ].copy()
        if not municipal.empty:
            result = municipal

    result["nm_municipio"] = result["nm_municipio"].fillna("").astype(str).str.strip()
    result["qt_votos"] = pd.to_numeric(result["qt_votos"], errors="coerce").fillna(0)
    result = result[result["nm_municipio"].ne("") & result["qt_votos"].gt(0)]
    if result.empty:
        return pd.DataFrame()

    agg_map = {"qt_votos": "sum"}
    if "qt_secoes_com_voto" in result.columns:
        result["qt_secoes_com_voto"] = pd.to_numeric(
            result["qt_secoes_com_voto"], errors="coerce"
        ).fillna(0)
        agg_map["qt_secoes_com_voto"] = "sum"

    result = (
        result.groupby("nm_municipio", as_index=False)
        .agg(agg_map)
        .sort_values("qt_votos", ascending=False)
        .reset_index(drop=True)
    )
    votos_total = float(result["qt_votos"].sum())
    if votos_total <= 0:
        return pd.DataFrame()

    result["rank_municipio"] = np.arange(1, len(result) + 1)
    result["pct_votos"] = result["qt_votos"] / votos_total
    result["votos_acumulados"] = result["qt_votos"].cumsum()
    result["pct_acumulado"] = result["votos_acumulados"] / votos_total
    return result


def _concentration_reference_rows(concentration_df: pd.DataFrame) -> pd.DataFrame:
    if concentration_df.empty:
        return pd.DataFrame()
    total_rows = len(concentration_df)
    points = [point for point in (1, 5, 15, 20) if point <= total_rows]
    if total_rows not in points:
        points.append(total_rows)
    rows = concentration_df.iloc[[point - 1 for point in points]].copy()
    rows["referencia"] = [f"Top {point}" if point < total_rows else "Todos" for point in points]
    rows["referencia_rank"] = points
    return rows


def comparable_polygon_votes(mesh: pd.DataFrame, rows: pd.DataFrame, year: str) -> pd.DataFrame | None:
    history_votes = f"qt_votos_candidato_bairro_{year}"
    history_valid = f"qt_votos_validos_bairro_{year}"
    current_matched_votes = f"qt_votos_candidato_bairro_2026_locais_correspondidos_{year}"
    current_matched_valid = f"qt_votos_validos_bairro_2026_locais_correspondidos_{year}"
    source_diff = f"diff_market_share_bairro_pp_vs_{year}"
    required = {
        history_votes, history_valid, current_matched_votes,
        current_matched_valid, source_diff,
    }
    if not required.issubset(rows.columns):
        return None

    for column in required:
        rows[column] = pd.to_numeric(rows[column], errors="coerce")
    full_votes = (
        rows.groupby("_code", as_index=False)
        .agg(votos_2026=("qt_votos", "sum"))
    )
    comparable = rows.loc[
        rows[source_diff].notna()
        & rows[history_votes].notna()
        & rows[history_valid].notna()
        & rows[current_matched_votes].notna()
        & rows[current_matched_valid].notna()
    ]
    if comparable.empty:
        return None

    comparison = (
        comparable.groupby("_code", as_index=False)
        .agg(
            votos_referencia=(history_votes, "sum"),
            validos_referencia=(history_valid, "sum"),
            votos_2026_comparaveis=(current_matched_votes, "sum"),
            validos_2026_comparaveis=(current_matched_valid, "sum"),
        )
    )
    comparison["share_referencia"] = np.where(
        comparison["validos_referencia"].gt(0),
        comparison["votos_referencia"] / comparison["validos_referencia"] * 100,
        np.nan,
    )
    comparison["share_2026"] = np.where(
        comparison["validos_2026_comparaveis"].gt(0),
        comparison["votos_2026_comparaveis"] / comparison["validos_2026_comparaveis"] * 100,
        np.nan,
    )
    comparison["diff_pp"] = comparison["share_2026"] - comparison["share_referencia"]
    comparison = full_votes.merge(comparison, on="_code", how="left")

    by_code = comparison.set_index("_code")
    mesh["votos_2026"] = mesh["id"].map(by_code["votos_2026"]).fillna(0)
    mesh["votos_referencia"] = mesh["id"].map(by_code["votos_referencia"])
    mesh["diff_pp"] = mesh["id"].map(by_code["diff_pp"])
    epsilon = 1e-9
    mesh["classe_diff"] = 0
    mesh.loc[mesh["diff_pp"].lt(-epsilon), "classe_diff"] = 1
    mesh.loc[mesh["diff_pp"].abs().le(epsilon), "classe_diff"] = 2
    mesh.loc[mesh["diff_pp"].gt(epsilon), "classe_diff"] = 3

    return mesh


def territorial_map_votes(votes: pd.DataFrame, kind: str, geojson: dict, tse: pd.DataFrame, municipalities: pd.DataFrame):
    if kind == "votos_mesorregiao":
        totals = votes.groupby(votes["nm_mesorregiao"].map(_normalized_name))["qt_votos"].sum()
        mesoregion_geojson = geojson.get("mesoregions", {})
        features = mesoregion_geojson.get("features", [])
        if not features:
            return None
        frame = pd.DataFrame({"nome": [feature["properties"]["id"] for feature in features]})
        frame["votos"] = frame["nome"].map(_normalized_name).map(totals).fillna(0)
        frame["votos"] = pd.to_numeric(frame["votos"], errors="coerce").fillna(0)
        return frame, mesoregion_geojson, totals
    frame = votes.copy()
    if "nivel_territorial" in frame.columns:
        rows = frame["nivel_territorial"].astype(str).str.lower().eq("municipio")
        if rows.any():
            frame = frame[rows]
    if "cd_ibge_municipio" in frame.columns:
        frame["codigo_ibge"] = frame["cd_ibge_municipio"].astype("string")
    else:
        code_col = next((col for col in ("cd_municipio", "CD_MUNICIPIO", "codigo_tse") if col in frame), None)
        if code_col is None:
            return None
        frame["codigo_tse"] = frame[code_col].astype("string")
        frame = frame.merge(tse[["codigo_tse", "codigo_ibge"]], on="codigo_tse", how="left")
    frame = frame.groupby("codigo_ibge", as_index=False)["qt_votos"].sum().rename(columns={"qt_votos": "votos"})
    frame["codigo_ibge"] = frame["codigo_ibge"].astype("string")
    frame = frame.dropna(subset=["codigo_ibge"])
    frame = frame.groupby("codigo_ibge", as_index=False)["votos"].sum()
    all_cities = municipalities[["codigo_ibge", "nome"]].drop_duplicates("codigo_ibge")
    frame = all_cities.merge(frame, on="codigo_ibge", how="left")
    frame["votos"] = pd.to_numeric(frame["votos"], errors="coerce").fillna(0)
    frame["codigo_ibge_str"] = frame["codigo_ibge"].astype("string")
    return frame, geojson, None


def _normalized_text(value: object) -> str:
    value = "" if value is None or pd.isna(value) else str(value)
    return " ".join("".join(
        char for char in unicodedata.normalize("NFKD", value.strip().upper())
        if not unicodedata.combining(char)
    ).split())


def territory_ranking(df: pd.DataFrame | None, label_col: str, limit: int | None) -> pd.DataFrame:
    if df is None or df.empty or "qt_votos" not in df.columns or label_col not in df.columns:
        ranking = pd.DataFrame({"territorio": ["Sem dados"], "qt_votos": [0.0], "pct": [0.0]})
    else:
        ranking = df.copy()
        ranking["qt_votos"] = pd.to_numeric(ranking["qt_votos"], errors="coerce").fillna(0)
        ranking[label_col] = ranking[label_col].fillna("Nao informado").astype(str).str.strip()
        ranking.loc[ranking[label_col].eq(""), label_col] = "Nao informado"
        ranking = (
            ranking.groupby(label_col, as_index=False)["qt_votos"]
            .sum()
            .sort_values("qt_votos", ascending=False)
        )
        if limit is not None:
            ranking = ranking.head(limit)
        total_votes = float(pd.to_numeric(df["qt_votos"], errors="coerce").fillna(0).sum())
        ranking["pct"] = np.where(total_votes > 0, ranking["qt_votos"] / total_votes, 0.0)
        ranking = ranking.sort_values("qt_votos", ascending=True)
        ranking = ranking.rename(columns={label_col: "territorio"})

    ranking["qt_votos"] = pd.to_numeric(ranking["qt_votos"], errors="coerce").fillna(0)
    ranking["pct"] = pd.to_numeric(ranking["pct"], errors="coerce").fillna(0)
    return ranking


def municipal_vote_summary(df: pd.DataFrame | None):
    municipal = pd.DataFrame()
    if df is not None and not df.empty and {"nm_municipio", "qt_votos"}.issubset(df.columns):
        municipal = df.copy()
        if "nivel_territorial" in municipal.columns:
            city_rows = municipal[municipal["nivel_territorial"].astype(str).str.lower().eq("municipio")]
            if not city_rows.empty:
                municipal = city_rows
        municipal["qt_votos"] = pd.to_numeric(municipal["qt_votos"], errors="coerce").fillna(0)
        municipal["nm_municipio"] = municipal["nm_municipio"].fillna("").astype(str).str.strip()
        municipal = municipal[municipal["nm_municipio"].ne("")]

    if municipal.empty:
        return None
    by_city = municipal.groupby(municipal["nm_municipio"].map(_normalized_text))["qt_votos"].sum()
    by_city = by_city[by_city.index != ""]
    total = float(by_city.sum())
    with_votes = int(by_city.gt(0).sum())
    leader_share = float(by_city.max() / total) if total > 0 and not by_city.empty else 0.0
    leader_key = str(by_city.idxmax()) if not by_city.empty else ""
    leader_rows = municipal[municipal["nm_municipio"].map(_normalized_text).eq(leader_key)]
    leader_name = str(leader_rows.iloc[0]["nm_municipio"]).title() if not leader_rows.empty else "—"
    leader_votes = float(by_city.max()) if not by_city.empty else 0.0
    return total, with_votes, leader_share, leader_name, leader_votes


def leading_mesoregion(df: pd.DataFrame | None) -> tuple[str, float] | None:
    municipal = _municipal_votes_frame(df)
    if municipal is not None and {"nm_mesorregiao", "qt_votos"}.issubset(municipal.columns):
        by_meso = (
            municipal.assign(qt_votos=pd.to_numeric(municipal["qt_votos"], errors="coerce").fillna(0))
            .groupby("nm_mesorregiao", as_index=False)["qt_votos"]
            .sum()
            .sort_values("qt_votos", ascending=False)
        )
        if not by_meso.empty:
            return str(by_meso.iloc[0]["nm_mesorregiao"]), by_meso.iloc[0]["qt_votos"]

    return None


def neighborhood_vote_summary(
    df: pd.DataFrame | None, municipality_code: str | None, year: str | None,
    reference_df: pd.DataFrame | None,
):
    required = {"cd_ibge_municipio", "nm_bairro", "qt_votos"}
    municipality_rows = pd.DataFrame()
    rows = pd.DataFrame()
    if df is not None and municipality_code is not None and required.issubset(df.columns):
        codes = df["cd_ibge_municipio"].astype("string")
        municipality_rows = df.loc[codes.eq(str(municipality_code))].copy()
        rows = municipality_rows[["nm_bairro", "qt_votos"]].copy()
        if "cd_bairro" in municipality_rows:
            rows["cd_bairro"] = municipality_rows["cd_bairro"]
        rows["nm_bairro"] = rows["nm_bairro"].fillna("").astype(str).str.strip()
        rows["qt_votos"] = pd.to_numeric(rows["qt_votos"], errors="coerce").fillna(0)
        rows = rows.loc[rows["nm_bairro"].ne("")]

    municipality_total = pd.to_numeric(
        municipality_rows.get("qt_votos", pd.Series(dtype=float)), errors="coerce"
    ).fillna(0).sum()
    source = reference_df if reference_df is not None else df
    vote_column = f"qt_votos_candidato_bairro_{year}" if year in {"2018", "2022"} else "qt_votos"
    candidate_total = None
    if source is not None and vote_column in source:
        values = pd.to_numeric(source[vote_column], errors="coerce")
        if values.notna().any():
            candidate_total = float(values.sum())
    candidate_share = (
        municipality_total / candidate_total
        if not municipality_rows.empty and candidate_total is not None and candidate_total > 0 else None
    )

    municipality = (municipality_total, candidate_share) if not municipality_rows.empty else None
    if rows.empty:
        return municipality, None
    rows["_bairro"] = rows["nm_bairro"].map(_normalized_text)
    if "cd_bairro" in rows:
        rows["_bairro"] = rows["cd_bairro"].astype("string").str.strip()
        rows = rows.loc[rows["_bairro"].notna() & rows["_bairro"].ne("")]
    by_name = rows.groupby("_bairro")["qt_votos"].sum()
    by_name = by_name.loc[by_name.index != ""]
    total = float(by_name.sum())
    with_votes = int(by_name.gt(0).sum())
    leader_key = str(by_name.idxmax()) if total > 0 else ""
    leader_name = (
        str(rows.loc[rows["_bairro"].eq(leader_key), "nm_bairro"].iloc[0]).title()
        if leader_key else "—"
    )
    leader_votes = float(by_name.max()) if total > 0 else 0.0
    share = leader_votes / total if total > 0 else 0.0
    return municipality, (total, with_votes, leader_name, leader_votes, share)
