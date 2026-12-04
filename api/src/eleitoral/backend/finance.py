"""Financial indicators and scopes for the campaign accounts."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation

import numpy as np
import pandas as pd


FIELDS = (
    "total_contratado", "total_pago", "taxa_execucao_pct", "saldo_em_aberto",
    "saldo_liquido", "excesso_pago_conhecido", "contratado_sem_pagamento",
    "defasagem_media_conhecida_dias",
)


def financial_values(frame: pd.DataFrame | None) -> dict[str, Decimal | None]:
    """Read one candidate summary without summing repeated or unrelated totals."""
    values = {}
    for field in ("receita_total", "receita_financeira", "receita_estimavel", "despesa_contratada", "despesa_paga"):
        value = None
        if frame is not None and len(frame) == 1 and field in frame.columns:
            try:
                parsed = Decimal(str(frame.iloc[0][field]))
                if parsed.is_finite():
                    value = parsed
            except (InvalidOperation, ValueError, TypeError):
                pass
        values[field] = value
    for field, left, right in (
        ("resultado", "receita_financeira", "despesa_paga"),
        ("saldo_a_pagar", "despesa_contratada", "despesa_paga"),
    ):
        values[field] = values[left] - values[right] if values[left] is not None and values[right] is not None else None
    return values


def execution_scope(frame: pd.DataFrame | None, breakdown: str, group_key: str | None = None) -> pd.DataFrame:
    if frame is None or "recorte" not in frame:
        return pd.DataFrame()
    selected = frame.loc[frame["recorte"].astype(str).str.strip().str.casefold() == breakdown].copy()
    if group_key is not None:
        if "grupo_chave" not in selected:
            return selected.iloc[:0]
        selected = selected.loc[selected["grupo_chave"].astype(str) == group_key].copy()
    return selected


def execution_values(frame: pd.DataFrame | None, breakdown: str = "global") -> dict[str, Decimal | None]:
    values = dict.fromkeys(FIELDS)
    if frame is None or frame.empty:
        return values
    if "recorte" in frame:
        frame = execution_scope(frame, breakdown)
    if len(frame) != 1:
        return values
    row = frame.iloc[0]
    for field in FIELDS:
        try:
            value = Decimal(str(row.get(field)))
            signed = field in {"saldo_liquido", "defasagem_media_conhecida_dias"}
            if value.is_finite() and (signed or value >= 0):
                values[field] = value
        except (InvalidOperation, ValueError, TypeError):
            pass
    return values


def filter_donors(frame: pd.DataFrame, donor_type: str, top_only: bool, status: str) -> pd.DataFrame:
    result = frame.copy()
    if "tipo_doador" in result:
        types = result["tipo_doador"].astype("string").str.strip().str.casefold().str.replace("á", "a")
        result = result.loc[types == donor_type].copy()
    elif donor_type != "imediato":
        return result.iloc[:0]
    if top_only:
        if "eh_top10" in result:
            flags = result["eh_top10"].astype("string").str.strip().str.casefold()
            result = result.loc[flags.isin(["true", "1", "1.0", "sim"])].copy()
        elif "rank_doador" in result:
            result = result.loc[pd.to_numeric(result["rank_doador"], errors="coerce").between(1, 10)].copy()
        else:
            return result.iloc[:0]
    if status != "Todas as situações" and "situacao_atribuicao" in result:
        statuses = result["situacao_atribuicao"].fillna("Não informada").astype(str).str.strip().str.casefold()
        result = result.loc[statuses == status].copy()
    return result


def donor_kpis(frame: pd.DataFrame | None, *, donor_type: str | None = "imediato") -> dict:
    result = dict(name=None, amount=None, top10=None, coverage=None, count=None)
    if frame is None or frame.empty:
        return result
    if donor_type is not None and "tipo_doador" in frame:
        frame = frame.loc[frame["tipo_doador"].astype(str).str.strip().str.casefold() == donor_type]
        if frame.empty:
            return result
    result["count"] = len(frame)
    if "cobertura_atribuicao_pct" in frame:
        coverage = pd.to_numeric(frame["cobertura_atribuicao_pct"], errors="coerce")
        valid = coverage.dropna().unique()
        if len(valid) == 1 and coverage.notna().all() and 0 <= valid[0] <= 100:
            result["coverage"] = float(valid[0])
    if "rank_doador" not in frame:
        return result
    ranks = pd.to_numeric(frame["rank_doador"], errors="coerce")
    ranked = frame.loc[ranks.notna() & (ranks >= 1) & (ranks % 1 == 0)].copy()
    ranked["_rank"] = ranks.loc[ranked.index]
    if ranked["_rank"].duplicated().any():
        return result
    ranked = ranked.sort_values("_rank")
    first = ranked.loc[ranked["_rank"] == 1]
    if len(first) == 1:
        row = first.iloc[0]
        if "nm_doador" in row and pd.notna(row["nm_doador"]) and str(row["nm_doador"]).strip():
            result["name"] = str(row["nm_doador"]).strip()
        try:
            value = Decimal(str(row.get("valor_atribuido")))
            if value.is_finite() and value >= 0:
                result["amount"] = value
        except (InvalidOperation, ValueError, TypeError):
            pass
    top = ranked.loc[ranked["_rank"] <= 10]
    if not top.empty and "pct_receita_total" in top:
        shares = pd.to_numeric(top["pct_receita_total"], errors="coerce")
        if shares.notna().all() and shares.between(0, 100).all():
            total = float(shares.sum())
            if total <= 100.000001:
                result["top10"] = min(total, 100)
    return result


def _decimal(value: object) -> Decimal | None:
    try:
        parsed = Decimal(str(value))
        return parsed if parsed.is_finite() else None
    except (InvalidOperation, ValueError, TypeError):
        return None


def revenue_composition(frame: pd.DataFrame | None) -> tuple[list[Decimal], Decimal, list[Decimal]] | None:
    values = financial_values(frame)
    amounts = [values["receita_financeira"], values["receita_estimavel"]]
    if any(value is None or value < 0 for value in amounts):
        return None
    total = sum(amounts)
    if total <= 0:
        return None
    shares = [value / total * 100 for value in amounts]
    return amounts, total, shares


def budget_funnel_amounts(frame: pd.DataFrame | None) -> list[Decimal] | None:
    values = financial_values(frame)
    fields = ("receita_total", "receita_financeira", "despesa_contratada", "despesa_paga")
    amounts = [values[field] for field in fields]
    if any(value is None or value < 0 for value in amounts) or not any(amounts):
        return None
    return amounts


def budget_commitment(frame: pd.DataFrame | None) -> float | None:
    values = financial_values(frame)
    revenue, contracted = values["receita_total"], values["despesa_contratada"]
    if revenue is None or contracted is None or revenue <= 0 or contracted < 0:
        return None
    percentage = float(contracted / revenue * 100)
    return percentage


def execution_comparison(frame: pd.DataFrame | None, breakdown: str) -> tuple[pd.DataFrame, int]:
    required = {"recorte", "grupo_chave", "grupo_descricao", "total_contratado", "total_pago"}
    if frame is None or frame.empty or not required.issubset(frame.columns):
        return pd.DataFrame(), 0
    data = frame.loc[frame["recorte"].astype(str).str.strip().str.casefold() == breakdown].copy()
    if data.empty or data["grupo_chave"].duplicated().any():
        return pd.DataFrame(), 0
    for field in ("total_contratado", "total_pago"):
        data[field] = pd.to_numeric(data[field], errors="coerce")
    data["_volume"] = data[["total_contratado", "total_pago"]].max(axis=1)
    data = data.sort_values(["_volume", "grupo_chave"], ascending=[False, True], kind="stable")
    if breakdown == "fornecedor":
        data = data.head(10)
    valid = (np.isfinite(data["total_contratado"]) & np.isfinite(data["total_pago"])
             & (data["total_contratado"] >= 0) & (data["total_pago"] >= 0))
    omitted = int((~valid).sum())
    data = data.loc[valid].copy()
    return data, omitted


def funding_source_rows(frame: pd.DataFrame | None) -> tuple[pd.DataFrame, int]:
    required = {"fonte_chave", "fonte_descricao", "receita_total", "despesa_paga"}
    if frame is None or frame.empty or not required.issubset(frame.columns):
        return pd.DataFrame(), 0
    data = frame.copy()
    if data["fonte_chave"].isna().any() or data["fonte_chave"].duplicated().any():
        return pd.DataFrame(), 0
    for field in ("receita_total", "despesa_paga"):
        data[field] = pd.to_numeric(data[field], errors="coerce")
    valid = (np.isfinite(data["receita_total"]) & np.isfinite(data["despesa_paga"])
             & (data["receita_total"] >= 0) & (data["despesa_paga"] >= 0))
    omitted = int((~valid).sum())
    data = data.loc[valid].sort_values("receita_total", ascending=False, kind="stable")
    return data, omitted


def ranked_donors(frame: pd.DataFrame | None, *, donor_type: str | None, top_only: bool) -> pd.DataFrame:
    required = {"rank_doador", "nm_doador", "valor_atribuido"}
    if frame is None or frame.empty or not required.issubset(frame.columns):
        return pd.DataFrame()
    frame = frame.copy()
    if donor_type is not None and "tipo_doador" in frame:
        frame = frame.loc[frame["tipo_doador"].astype(str).str.strip().str.casefold() == donor_type].copy()
    frame["_rank"] = pd.to_numeric(frame["rank_doador"], errors="coerce")
    frame = frame.loc[(frame["_rank"] >= 1) & (frame["_rank"] % 1 == 0)].copy()
    if top_only:
        frame = frame.loc[frame["_rank"] <= 10].copy()
    if frame["_rank"].duplicated().any():
        return pd.DataFrame()
    frame["_amount"] = pd.to_numeric(frame["valor_atribuido"], errors="coerce")
    frame = frame.loc[np.isfinite(frame["_amount"]) & (frame["_amount"] >= 0)
                      & frame["nm_doador"].notna()].copy()
    frame["_name"] = frame["nm_doador"].astype(str).str.strip()
    frame = frame.loc[frame["_name"] != ""].sort_values("_rank")
    return frame


def destination_rows(frame: pd.DataFrame | None, source: str | None, breakdown: str) -> pd.DataFrame:
    required = {"fonte_chave", "recorte", "grupo_descricao", "valor_pago", "pct_total_pago"}
    if frame is None or frame.empty or not required.issubset(frame.columns):
        return pd.DataFrame()
    data = frame.loc[frame["recorte"].astype(str).str.strip().str.casefold() == breakdown].copy()
    if source is not None:
        data = data.loc[data["fonte_chave"].astype(str) == source].copy()
    data["_amount"] = pd.to_numeric(data["valor_pago"], errors="coerce")
    data = data.sort_values("_amount", ascending=False, kind="stable")
    data["pct_total_pago"] = pd.to_numeric(data["pct_total_pago"], errors="coerce")
    if "nr_cpf_cnpj_fornecedor" in data:
        data["nr_cpf_cnpj_fornecedor"] = data["nr_cpf_cnpj_fornecedor"].astype("string")
    columns = [column for column in ("fonte_descricao", "grupo_descricao", "nr_cpf_cnpj_fornecedor",
                                     "natureza_despesa", "valor_pago", "pct_total_pago") if column in data]
    return data[columns].reset_index(drop=True)


def donor_audit_rows(frame: pd.DataFrame | None, *, donor_type: str | None = "imediato") -> pd.DataFrame:
    if frame is None or frame.empty or "rank_doador" not in frame:
        return pd.DataFrame()
    frame = frame.copy()
    if donor_type is not None and "tipo_doador" in frame:
        frame = frame.loc[frame["tipo_doador"].astype(str).str.strip().str.casefold() == donor_type].copy()
    columns = [column for column in ("rank_doador", "nm_doador", "nr_cpf_cnpj_doador", "valor_atribuido",
                                     "pct_receita_total", "qt_receitas_vinculadas") if column in frame]
    frame = frame[columns].copy()
    for column in ("rank_doador", "pct_receita_total", "qt_receitas_vinculadas"):
        if column in frame:
            frame[column] = pd.to_numeric(frame[column], errors="coerce")
    if "nr_cpf_cnpj_doador" in frame:
        frame["nr_cpf_cnpj_doador"] = frame["nr_cpf_cnpj_doador"].astype("string")
    return frame.sort_values("rank_doador", na_position="last")
