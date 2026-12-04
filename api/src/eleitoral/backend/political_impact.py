
"""Political strength and parliamentary activity by municipality."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .voting import _normalized_name
from .voting import _normalized_text

LOCAL_STRENGTH_CLASSES = (
    'Máquina eficiente',
    'Traição ou máquina inoperante',
    'Voto orgânico / opinião',
    'Sem penetração',
)


def _territorial_code(values: pd.Series) -> pd.Series:
    return values.astype("string").str.strip().str.replace(r"\.0$", "", regex=True)

def political_strength(
    capital_local: pd.DataFrame | None, votes: pd.DataFrame | None,
    tse: pd.DataFrame | None, municipalities: pd.DataFrame | None,
) -> tuple[pd.DataFrame, float | None, list[dict[str, object]]]:
    capital_required = {"cd_municipio", "nm_municipio", "capital_local_0a100"}
    vote_required = {
        "cd_municipio",
        "nm_municipio",
        "qt_votos",
        "qt_votos_validos_municipio",
        "pct_market_share",
    }
    if (
        tse is None
        or municipalities is None
        or municipalities.empty
        or capital_local is None
        or capital_local.empty
        or votes is None
        or votes.empty
        or not capital_required.issubset(capital_local.columns)
        or not vote_required.issubset(votes.columns)
    ):
        return pd.DataFrame(), None, []

    capital = capital_local.copy()
    capital["_codigo_tse"] = _territorial_code(capital["cd_municipio"])
    capital["capital_local_0a100"] = pd.to_numeric(
        capital["capital_local_0a100"], errors="coerce"
    )
    capital = (
        capital.sort_values("capital_local_0a100", ascending=False)
        .drop_duplicates("_codigo_tse")
    )

    municipal_votes = votes.copy()
    if "nivel_territorial" in municipal_votes.columns:
        levels = municipal_votes["nivel_territorial"].astype(str).str.strip().str.casefold()
        if levels.eq("municipio").any():
            municipal_votes = municipal_votes.loc[levels.eq("municipio")].copy()
    municipal_votes["_codigo_tse"] = _territorial_code(municipal_votes["cd_municipio"])
    for column in ("qt_votos", "qt_votos_validos_municipio", "pct_market_share"):
        municipal_votes[column] = pd.to_numeric(municipal_votes[column], errors="coerce")
    municipal_votes = municipal_votes.groupby("_codigo_tse", as_index=False).agg(
        nm_municipio=("nm_municipio", "first"),
        qt_votos=("qt_votos", "sum"),
        qt_votos_validos_municipio=("qt_votos_validos_municipio", "max"),
        pct_market_share=("pct_market_share", "first"),
    )

    valid_votes = float(municipal_votes["qt_votos_validos_municipio"].fillna(0).sum())
    candidate_votes = float(municipal_votes["qt_votos"].fillna(0).sum())
    if valid_votes > 0:
        statewide_market_share = candidate_votes / valid_votes * 100
    else:
        available_shares = municipal_votes["pct_market_share"].dropna()
        statewide_market_share = (
            float(available_shares.median()) if not available_shares.empty else 0.0
        )

    code_reference = tse[["codigo_tse", "codigo_ibge"]].drop_duplicates().copy()
    code_reference["codigo_tse"] = _territorial_code(code_reference["codigo_tse"])
    code_reference["codigo_ibge"] = _territorial_code(code_reference["codigo_ibge"])
    combined = capital.merge(municipal_votes, on="_codigo_tse", how="left")
    votes_by_name = municipal_votes.copy()
    votes_by_name["_municipio_norm"] = votes_by_name["nm_municipio"].map(
        _normalized_name
    )
    votes_by_name = votes_by_name.drop_duplicates("_municipio_norm").set_index(
        "_municipio_norm"
    )
    combined["_municipio_norm"] = combined["nm_municipio_x"].map(_normalized_name)
    for column in ("qt_votos", "pct_market_share"):
        combined[column] = combined[column].fillna(
            combined["_municipio_norm"].map(votes_by_name[column])
        )
    combined = combined.merge(
        code_reference,
        left_on="_codigo_tse",
        right_on="codigo_tse",
        how="left",
    )

    municipality_reference = municipalities[["codigo_ibge", "nome"]].drop_duplicates(
        "codigo_ibge"
    ).copy()
    municipality_reference["codigo_ibge"] = _territorial_code(
        municipality_reference["codigo_ibge"]
    )
    name_to_code = dict(
        zip(
            municipality_reference["nome"].map(_normalized_name),
            municipality_reference["codigo_ibge"],
        )
    )
    combined["codigo_ibge"] = combined["codigo_ibge"].fillna(
        combined["nm_municipio_x"].map(_normalized_name).map(name_to_code)
    )
    combined = combined.dropna(subset=["codigo_ibge"]).drop_duplicates("codigo_ibge")

    frame = municipality_reference.rename(columns={"nome": "municipio"}).merge(
        combined[[
            "codigo_ibge",
            "capital_local_0a100",
            "pct_market_share",
            "qt_votos",
        ]],
        on="codigo_ibge",
        how="left",
    )
    frame["codigo_ibge_str"] = frame["codigo_ibge"].astype("string")
    frame["municipio"] = frame["municipio"].fillna("Município")
    frame["capital_local_0a100"] = pd.to_numeric(
        frame["capital_local_0a100"], errors="coerce"
    )
    frame["pct_market_share"] = pd.to_numeric(
        frame["pct_market_share"], errors="coerce"
    )
    frame["qt_votos"] = pd.to_numeric(frame["qt_votos"], errors="coerce").fillna(0)
    note_high = frame["capital_local_0a100"].gt(50)
    market_share_high = frame["pct_market_share"].ge(statewide_market_share)
    valid_classification = (
        frame["capital_local_0a100"].notna()
        & frame["pct_market_share"].notna()
    )
    frame["classe_forca_local"] = np.select(
        [
            valid_classification & note_high & market_share_high,
            valid_classification & note_high & ~market_share_high,
            valid_classification & ~note_high & market_share_high,
        ],
        [
            "Máquina eficiente",
            "Traição ou máquina inoperante",
            "Voto orgânico / opinião",
        ],
        default="Sem penetração",
    )
    total_candidate_votes = float(frame["qt_votos"].sum())
    summaries: list[dict[str, object]] = []
    for classification in LOCAL_STRENGTH_CLASSES:
        class_rows = frame.loc[
            frame["classe_forca_local"].eq(classification)
        ].copy()
        class_votes = float(class_rows["qt_votos"].sum())
        leader = class_rows.sort_values("qt_votos", ascending=False).head(1)
        summaries.append({
            "classification": classification,
            "municipalities": int(len(class_rows)),
            "votes": class_votes,
            "vote_share": (
                class_votes / total_candidate_votes if total_candidate_votes > 0 else 0.0
            ),
            "leader": (
                str(leader.iloc[0]["municipio"]).title() if not leader.empty else "—"
            ),
            "leader_votes": (
                float(leader.iloc[0]["qt_votos"]) if not leader.empty else 0.0
            ),
        })

    return frame, statewide_market_share, summaries


def parliamentary_action(
    votos_df: pd.DataFrame | None,
    emendas_df: pd.DataFrame | None,
    df_tse_ref: pd.DataFrame | None,
    df_municipios_ref: pd.DataFrame | None,
    df_regioes_ref: pd.DataFrame | None,
) -> pd.DataFrame:
    if votos_df is None or votos_df.empty or emendas_df is None or emendas_df.empty:
        return pd.DataFrame()
    if "qt_votos" not in votos_df.columns:
        return pd.DataFrame()

    if df_tse_ref is None or df_municipios_ref is None:
        return pd.DataFrame()

    code_col = next(
        (
            col
            for col in (
                "cd_ibge_municipio",
                "codigo_ibge",
                "CD_MUNICIPIO",
                "cd_municipio",
                "codigo_tse",
                "codigo_municipio_tse",
            )
            if col in votos_df.columns
        ),
        None,
    )
    city_col = "nm_municipio" if "nm_municipio" in votos_df.columns else None
    rank_col = next(
        (
            col
            for col in (
                "rank_municipio",
                "ranking_municipio",
                "posicao_municipio",
                "posicao_candidato_municipio",
                "rank_candidato_municipio",
                "ranking_candidato_municipio",
            )
            if col in votos_df.columns
        ),
        None,
    )
    extra_vote_cols = [rank_col] if rank_col else []

    if code_col == "cd_ibge_municipio" or code_col == "codigo_ibge":
        votos_base = votos_df[[code_col, "qt_votos"] + ([city_col] if city_col else []) + extra_vote_cols].copy()
        votos_base = votos_base.rename(columns={code_col: "codigo_ibge", city_col or code_col: "municipio"})
        votos_base["codigo_ibge"] = votos_base["codigo_ibge"].astype("string")
    elif code_col:
        votos_base = votos_df[[code_col, "qt_votos"] + ([city_col] if city_col else []) + extra_vote_cols].copy()
        votos_base = votos_base.rename(columns={code_col: "codigo_tse", city_col or code_col: "municipio"})
        votos_base["codigo_tse"] = votos_base["codigo_tse"].astype("string")
        votos_base = votos_base.merge(
            df_tse_ref[["codigo_tse", "codigo_ibge", "nome_municipio"]],
            on="codigo_tse",
            how="left",
        )
        votos_base["municipio"] = votos_base["municipio"].fillna(votos_base["nome_municipio"])
    elif city_col:
        votos_base = votos_df[[city_col, "qt_votos"] + extra_vote_cols].copy().rename(columns={city_col: "municipio"})
        votos_base["municipio_norm"] = votos_base["municipio"].map(_normalized_name)
        votos_base = votos_base.merge(
            df_tse_ref[["codigo_ibge", "nome_municipio", "municipio_norm"]],
            on="municipio_norm",
            how="left",
        )
    else:
        return pd.DataFrame()

    votos_base["qt_votos"] = pd.to_numeric(votos_base["qt_votos"], errors="coerce").fillna(0)
    agg_map = {"qt_votos": "sum", "municipio": "first"}
    if rank_col and rank_col in votos_base.columns:
        votos_base[rank_col] = pd.to_numeric(votos_base[rank_col], errors="coerce")
        agg_map[rank_col] = "min"
    votos_base = (
        votos_base.dropna(subset=["codigo_ibge"])
        .groupby("codigo_ibge", as_index=False)
        .agg(agg_map)
    )

    emenda_value_col = next(
        (
            col
            for col in ("valor_pago_atualizado", "valor_empenhado_ano", "valor_indicado")
            if col in emendas_df.columns
        ),
        None,
    )
    if emenda_value_col is None:
        return pd.DataFrame()

    emendas = emendas_df.copy()
    if "cd_ibge_municipio" in emendas.columns:
        emendas["codigo_ibge"] = emendas["cd_ibge_municipio"].astype("string")
    elif "nm_municipio" in emendas.columns:
        emendas["municipio_norm"] = emendas["nm_municipio"].map(_normalized_name)
        emendas = emendas.merge(
            df_tse_ref[["codigo_ibge", "municipio_norm"]],
            on="municipio_norm",
            how="left",
        )
    elif "municipio" in emendas.columns:
        emendas["municipio_norm"] = emendas["municipio"].map(_normalized_name)
        emendas = emendas.merge(
            df_tse_ref[["codigo_ibge", "municipio_norm"]],
            on="municipio_norm",
            how="left",
        )
    else:
        return pd.DataFrame()

    emendas[emenda_value_col] = pd.to_numeric(emendas[emenda_value_col], errors="coerce").fillna(0)
    extra_emenda_cols = [
        col
        for col in (
            "valor_total_emendas_municipio",
            "total_votos_municipio",
            "indice_retorno_parlamentar",
            "classificacao_retorno_parlamentar",
        )
        if col in emendas.columns
    ]
    emendas_agg = {emenda_value_col: "sum", **{col: "first" for col in extra_emenda_cols}}
    emendas_base = (
        emendas.dropna(subset=["codigo_ibge"])
        .groupby("codigo_ibge", as_index=False)
        .agg(emendas_agg)
        .rename(columns={emenda_value_col: "valor_emendas"})
    )

    result = df_municipios_ref.copy()
    result["codigo_ibge"] = result["codigo_ibge"].astype("string")
    result = result.dropna(subset=["codigo_ibge"]).merge(votos_base, on="codigo_ibge", how="left")
    result = result.merge(emendas_base, on="codigo_ibge", how="left")
    result["qt_votos"] = pd.to_numeric(result["qt_votos"], errors="coerce").fillna(0)
    if "total_votos_municipio" in result.columns:
        result["qt_votos"] = (
            pd.to_numeric(result["total_votos_municipio"], errors="coerce")
            .fillna(result["qt_votos"])
            .fillna(0)
        )
    if "valor_total_emendas_municipio" in result.columns:
        result["valor_emendas"] = (
            pd.to_numeric(result["valor_total_emendas_municipio"], errors="coerce")
            .fillna(result["valor_emendas"])
            .fillna(0)
        )
    result["valor_emendas"] = pd.to_numeric(result["valor_emendas"], errors="coerce").fillna(0)
    result["municipio"] = result["municipio"].fillna(result.get("nome"))
    if df_regioes_ref is not None and not df_regioes_ref.empty:
        result = result.merge(
            df_regioes_ref[["codigo_ibge", "mesorregiao_nome", "regiao_imediata_nome"]],
            on="codigo_ibge",
            how="left",
        )
    result["codigo_ibge_str"] = result["codigo_ibge"].astype("string")
    result["municipio_exibicao"] = result["nome"].fillna(result["municipio"]).fillna("Município")
    result["municipio_contexto"] = result["municipio"].fillna(result["municipio_exibicao"]).astype(str)
    result["mesorregiao_exibicao"] = (
        result.get("mesorregiao_nome", pd.Series(index=result.index, dtype="object"))
        .fillna("Mesorregião não informada")
        .astype(str)
    )
    total_votes = float(result["qt_votos"].sum())
    result["pct_votos_total"] = np.where(total_votes > 0, result["qt_votos"] / total_votes, 0.0)
    if "indice_retorno_parlamentar" in result.columns:
        result["indice_retorno"] = pd.to_numeric(result["indice_retorno_parlamentar"], errors="coerce").fillna(0)
    else:
        result["indice_retorno"] = 0.0
    result["indice_retorno"] = pd.to_numeric(result["indice_retorno"], errors="coerce").replace([np.inf, -np.inf], 0).fillna(0)
    if rank_col and rank_col in result.columns:
        result["is_top3_vote"] = pd.to_numeric(result[rank_col], errors="coerce").le(3)
    else:
        top3_codes = set(result.nlargest(3, "qt_votos")["codigo_ibge"].dropna().astype("string"))
        result["is_top3_vote"] = result["codigo_ibge"].astype("string").isin(top3_codes)

    result["categoria_coerencia"] = (
        result.get("classificacao_retorno_parlamentar", pd.Series(index=result.index, dtype="object"))
        .fillna("Sem Expressão")
        .astype(str)
        .str.strip()
    )
    result.loc[result["categoria_coerencia"].eq(""), "categoria_coerencia"] = "Sem Expressão"
    result["categoria_coerencia"] = result["categoria_coerencia"].replace(
        {
            "Sem Expressao": "Sem Expressão",
            "sem expressao": "Sem Expressão",
            "sem expressão": "Sem Expressão",
        }
    )
    no_emendas = result["valor_emendas"].le(0)
    result.loc[no_emendas & result["qt_votos"].gt(0), "categoria_coerencia"] = "Votos sem emendas"
    result.loc[no_emendas & result["qt_votos"].le(0), "categoria_coerencia"] = "Sem votos nem emendas"
    result["motivo_cor"] = result["categoria_coerencia"].map(
        {
            "Reduto Atendido": "Classificação de retorno parlamentar informada no parquet.",
            "Investimento": "Classificação de retorno parlamentar informada no parquet.",
            "Reduto Desassistido": "Classificação de retorno parlamentar informada no parquet.",
            "Sem Expressão": "Classificação de retorno parlamentar informada no parquet.",
            "Votos sem emendas": "O candidato recebeu votos neste município, mas não destinou emendas.",
            "Sem votos nem emendas": "O candidato não recebeu votos nem destinou emendas neste município.",
        }
    ).fillna("Classificação de retorno parlamentar informada no parquet.")
    return result


def municipal_political_detail(
    municipality: str, selected_year: str,
    capital_local_df: pd.DataFrame | None, votes_df: pd.DataFrame | None,
):
    municipality_key = _normalized_text(municipality)
    capital_rows = pd.DataFrame()
    if (
        capital_local_df is not None
        and not capital_local_df.empty
        and "nm_municipio" in capital_local_df.columns
    ):
        capital_rows = capital_local_df[
            capital_local_df["nm_municipio"]
            .map(_normalized_text)
            .eq(municipality_key)
        ].copy()
    if capital_rows.empty:
        return None
    capital = capital_rows.iloc[0]

    municipal_votes = pd.DataFrame()
    if votes_df is not None and not votes_df.empty and "nm_municipio" in votes_df.columns:
        municipal_votes = votes_df.copy()
        if "nivel_territorial" in municipal_votes.columns:
            level = municipal_votes["nivel_territorial"].astype(str).str.casefold()
            if level.eq("municipio").any():
                municipal_votes = municipal_votes[level.eq("municipio")].copy()
        municipal_votes = municipal_votes[
            municipal_votes["nm_municipio"]
            .map(_normalized_text)
            .eq(municipality_key)
        ]

    votes = pd.to_numeric(
        municipal_votes.get("qt_votos", pd.Series(dtype=float)),
        errors="coerce",
    ).fillna(0).sum()
    if votes <= 0:
        votes = pd.to_numeric(
            pd.Series([capital.get(f"qt_votos_candidato_{selected_year}")]),
            errors="coerce",
        ).fillna(0).iloc[0]
    market_share_values = pd.to_numeric(
        municipal_votes.get("pct_market_share", pd.Series(dtype=float)),
        errors="coerce",
    ).dropna()
    market_share = (
        float(market_share_values.iloc[0])
        if not market_share_values.empty
        else None
    )

    return capital, votes, market_share


def municipal_elected(elected_df: pd.DataFrame | None, municipality: str, capital: pd.Series) -> pd.DataFrame:
    municipality_key = _normalized_text(municipality)
    local_elected = pd.DataFrame()
    if elected_df is not None and not elected_df.empty:
        municipality_code = str(capital.get("cd_municipio") or "").strip()
        if municipality_code and "cd_municipio" in elected_df.columns:
            local_elected = elected_df[
                elected_df["cd_municipio"].astype("string").str.strip().eq(
                    municipality_code
                )
            ].copy()
        if local_elected.empty and "nm_municipio" in elected_df.columns:
            local_elected = elected_df[
                elected_df["nm_municipio"]
                .map(_normalized_text)
                .eq(municipality_key)
            ].copy()

    if local_elected.empty:
        return local_elected
    for column in (
        "cargo_eleito",
        "nm_eleito",
        "sg_partido_eleito",
        "vinculo_politico",
        "afinidade_eleito_0a100",
    ):
        if column not in local_elected.columns:
            local_elected[column] = None
    local_elected["_cargo_ordem"] = (
        local_elected["cargo_eleito"]
        .astype(str)
        .str.casefold()
        .map(lambda value: 0 if "prefeit" in value else 1)
    )
    local_elected["afinidade_eleito_0a100"] = pd.to_numeric(
        local_elected["afinidade_eleito_0a100"],
        errors="coerce",
    )
    local_elected = local_elected.sort_values(
        ["_cargo_ordem", "afinidade_eleito_0a100", "nm_eleito"],
        ascending=[True, False, True],
    )
    return local_elected


def parliamentary_kpis(action_df: pd.DataFrame) -> tuple[float, float, pd.Series | None]:
    total_emendas = float(pd.to_numeric(action_df["valor_emendas"], errors="coerce").fillna(0).sum())
    top3_emendas = float(
        pd.to_numeric(action_df.loc[action_df["is_top3_vote"], "valor_emendas"], errors="coerce").fillna(0).sum()
    )
    reciprocidade = top3_emendas / total_emendas if total_emendas > 0 else 0.0

    total_votes = float(pd.to_numeric(action_df["qt_votos"], errors="coerce").fillna(0).sum())
    media_retorno = total_emendas / total_votes if total_votes > 0 else 0.0

    beneficiary = action_df.sort_values("valor_emendas", ascending=False).head(1)
    result = None if beneficiary.empty or float(beneficiary["valor_emendas"].iloc[0]) <= 0 else beneficiary.iloc[0]
    return reciprocidade, media_retorno, result


def parliamentary_class_summary(action: pd.DataFrame) -> dict[str, tuple[int, float]]:
    rows = action.assign(qt_votos=pd.to_numeric(action.get("qt_votos", pd.Series(dtype=float)), errors="coerce").fillna(0))
    total = float(rows["qt_votos"].sum())
    categories = rows.groupby(rows["categoria_coerencia"].astype(str))["qt_votos"].agg(["size", "sum"])
    return {
        category: (int(summary["size"]), float(summary["sum"]) / total if total > 0 else 0.0)
        for category, summary in categories.iterrows()
    }


def municipality_amendments(emendas_df: pd.DataFrame | None, codigo_ibge: str) -> pd.DataFrame | None:
    required = {"cd_ibge_municipio", "funcao_descricao", "tipo_indicacao", "valor_indicado"}
    if emendas_df is None or emendas_df.empty or not required.issubset(emendas_df.columns):
        return None
    emendas = emendas_df.copy()
    codes = emendas["cd_ibge_municipio"].astype("string")
    emendas = emendas[codes.eq(codigo_ibge)].copy()
    if emendas.empty:
        return pd.DataFrame()
    emendas["valor_indicado"] = pd.to_numeric(emendas["valor_indicado"], errors="coerce").fillna(0)
    for col in ("funcao_descricao", "tipo_indicacao"):
        emendas[col] = emendas[col].fillna("Não informado").astype(str).str.strip()
        emendas.loc[emendas[col].eq(""), col] = "Não informado"
    summary = (
        emendas.groupby(["funcao_descricao", "tipo_indicacao"], as_index=False)
        .agg(indicacoes=("valor_indicado", "size"), valor_indicado=("valor_indicado", "sum"))
        .sort_values("valor_indicado", ascending=False)
    )
    return summary


def match_amendment_municipalities(emendas_df: pd.DataFrame, reference: pd.DataFrame) -> pd.DataFrame:
    emendas_df = emendas_df.copy()
    if "cd_municipio" in emendas_df:
        codes = emendas_df["cd_municipio"].astype("string").str.replace(r"\.0$", "", regex=True)
        lookup = reference.drop_duplicates("codigo_tse").set_index("codigo_tse")["codigo_ibge"]
        emendas_df["cd_ibge_municipio"] = codes.map(lookup)
        ibge_codes = set(reference["codigo_ibge"].astype("string"))
        emendas_df["cd_ibge_municipio"] = emendas_df["cd_ibge_municipio"].fillna(codes.where(codes.isin(ibge_codes)))
    else:
        emendas_df["cd_ibge_municipio"] = pd.NA
    name_column = next((col for col in ("nm_municipio", "municipio") if col in emendas_df), None)
    if name_column:
        unique_names = reference.drop_duplicates(["municipio_norm", "codigo_ibge"])
        unique_names = unique_names.loc[~unique_names["municipio_norm"].duplicated(keep=False)]
        lookup = unique_names.set_index("municipio_norm")["codigo_ibge"]
        emendas_df["cd_ibge_municipio"] = emendas_df["cd_ibge_municipio"].fillna(
            emendas_df[name_column].map(_normalized_name).map(lookup)
        )
    return emendas_df
