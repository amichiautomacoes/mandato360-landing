from __future__ import annotations

from hmac import digest
from typing import Annotated

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from eleitoral.backend import finance

from .common import SelectedCandidate, integer, label, number, require_api_key
from .models import (
    Balanco, ComparacaoExecucao, Destino, Doador, Doadores, Dre, Execucao, Fonte,
    Opcao, Recursos, RecorteDestino, RecorteExecucao, TipoDoador,
)


router = APIRouter(tags=["DRE Campanha"])


class DreFilters(BaseModel):
    tipo_doador: TipoDoador = "imediato"
    top10: bool = True
    situacao_atribuicao: str | None = Field(None, max_length=100)
    recorte_execucao: RecorteExecucao = "global"
    grupo_execucao: str | None = Field(None, pattern=r"^[0-9a-f]{64}$")
    comparar_execucao: RecorteDestino = "categoria"
    recorte_destino: RecorteDestino = "categoria"
    fonte: str | None = Field(None, max_length=120)


def _balanco(frame: pd.DataFrame | None) -> Balanco:
    composition = finance.revenue_composition(frame)
    return Balanco(
        **finance.financial_values(frame),
        comprometimento_pct=number(finance.budget_commitment(frame)),
        composicao_receita_pct=dict(zip(("financeira", "estimavel"), composition[2])) if composition else None,
        funil_disponivel=finance.budget_funnel_amounts(frame) is not None,
    )


def _situacoes(frame: pd.DataFrame) -> list[str]:
    if "situacao_atribuicao" not in frame:
        return []
    values = frame["situacao_atribuicao"].fillna("Não informada").astype(str).str.strip().str.casefold()
    return sorted(set(values) - {""})


def _doadores(frame: pd.DataFrame | None, filters: DreFilters) -> Doadores:
    source = frame if frame is not None else pd.DataFrame()
    all_statuses = "Todas as situações"
    scope = finance.filter_donors(source, filters.tipo_doador, False, all_statuses)
    status = (filters.situacao_atribuicao or "").strip().casefold() or all_statuses
    selected = finance.filter_donors(source, filters.tipo_doador, filters.top10, status)
    indicators = finance.donor_kpis(selected, donor_type=None)
    pending = None
    if "qt_vinculos_pendentes" in selected and not selected.empty:
        counts = pd.to_numeric(selected["qt_vinculos_pendentes"], errors="coerce")
        unique = counts.dropna().unique()
        if len(unique) == 1 and counts.notna().all():
            value = integer(unique[0])
            if value is not None and value >= 0:
                pending = value
    ranking = finance.ranked_donors(selected, donor_type=None, top_only=filters.top10)
    return Doadores(
        tipo=filters.tipo_doador, top10=filters.top10,
        situacoes_disponiveis=_situacoes(scope), situacoes_no_recorte=_situacoes(selected),
        vinculos_pendentes=pending, maior_doador=indicators["name"],
        valor_maior_doador=indicators["amount"], concentracao_top10_pct=indicators["top10"],
        cobertura_pct=indicators["coverage"], total_no_recorte=indicators["count"],
        ranking=[
            Doador(
                rank=int(row["_rank"]), nome=row["_name"], valor_atribuido=finance._decimal(row["valor_atribuido"]),
                pct_receita_total=number(row.get("pct_receita_total")),
                qt_receitas_vinculadas=integer(row.get("qt_receitas_vinculadas")),
            )
            for row in ranking.to_dict("records")
        ],
    )


def _execucao(frame: pd.DataFrame | None, filters: DreFilters, key: str) -> Execucao:
    breakdown = filters.recorte_execucao
    selected = finance.execution_scope(frame, breakdown)
    groups: dict[str, tuple[str, str]] = {}
    if breakdown != "global":
        name_col = "categoria" if breakdown == "categoria" else "nm_fornecedor"
        for row in selected.to_dict("records"):
            original = label(row.get("grupo_chave"))
            if original is None:
                continue
            external = _grupo_id(key, breakdown, original)
            name = label(row.get(name_col)) or label(row.get("grupo_descricao")) or "Não identificado"
            groups[external] = (original, name)

    group_id = filters.grupo_execucao
    ordered = sorted(groups.items(), key=lambda item: (item[1][1].casefold(), item[0]))
    if group_id is None and ordered:
        group_id = ordered[0][0]
    if group_id is not None:
        if group_id not in groups:
            raise HTTPException(404, "Grupo de execução indisponível para este recorte.")
        selected = finance.execution_scope(frame, breakdown, groups[group_id][0])

    comparison_scope: RecorteDestino = filters.comparar_execucao if breakdown == "global" else breakdown
    comparison, omitted = finance.execution_comparison(frame if breakdown == "global" else selected, comparison_scope)
    return Execucao(
        **finance.execution_values(selected, breakdown),
        recorte=breakdown, grupo_selecionado=group_id,
        grupos=[Opcao(id=external, nome=name) for external, (_, name) in ordered],
        comparacao_recorte=comparison_scope, comparacao_omitidos=omitted,
        comparacao=[
            ComparacaoExecucao(
                grupo=Opcao(
                    id=_grupo_id(key, comparison_scope, str(row["grupo_chave"])),
                    nome=label(row["grupo_descricao"]) or "Não identificado",
                ),
                total_contratado=finance._decimal(row["total_contratado"]),
                total_pago=finance._decimal(row["total_pago"]),
            )
            for row in comparison.to_dict("records")
        ],
    )


def _grupo_id(key: str, scope: str, original: str) -> str:
    # O identificador da origem pode corresponder a um CPF ou CNPJ.
    return digest(key.encode(), f"execucao/{scope}/{original}".encode(), "sha256").hex()


def _recursos(origins: pd.DataFrame | None, destinations: pd.DataFrame | None, filters: DreFilters) -> Recursos:
    rows, omitted = finance.funding_source_rows(origins)
    options = {}
    for frame in (origins, destinations):
        if frame is None or not {"fonte_chave", "fonte_descricao"}.issubset(frame.columns):
            continue
        for key, name in frame[["fonte_chave", "fonte_descricao"]].dropna(subset=["fonte_chave"]).itertuples(index=False):
            options[str(key)] = label(name) or "Fonte não informada"
    selected = finance.destination_rows(destinations, filters.fonte, filters.recorte_destino)
    return Recursos(
        fontes_omitidas=omitted, recorte_destino=filters.recorte_destino,
        fontes_disponiveis=[Opcao(id=key, nome=name) for key, name in sorted(options.items(), key=lambda item: (item[1], item[0]))],
        fontes=[
            Fonte(
                id=str(row["fonte_chave"]), nome=label(row["fonte_descricao"]) or "Fonte não informada",
                receita_total=finance._decimal(row["receita_total"]),
                receita_financeira=finance._decimal(row.get("receita_financeira")),
                despesa_paga=finance._decimal(row["despesa_paga"]),
                saldo_financeiro_observado=finance._decimal(row.get("saldo_financeiro_observado")),
                taxa_utilizacao_financeira_pct=number(row.get("taxa_utilizacao_financeira_pct")),
            )
            for row in rows.to_dict("records")
        ],
        destino=[
            Destino(
                fonte=label(row.get("fonte_descricao")), descricao=label(row["grupo_descricao"]) or "Não identificado",
                valor_pago=finance._decimal(row["valor_pago"]), pct_total_pago=number(row["pct_total_pago"]),
            )
            for row in selected.to_dict("records")
        ],
    )


@router.get("/candidatos/{candidato_id}/{ano}/dre")
def dre(
    context: SelectedCandidate, filters: Annotated[DreFilters, Query()],
    api_key: Annotated[str, Depends(require_api_key)],
) -> Dre:
    summary = context.read("resumo_financeiro")
    donors = context.read("concentracao_doadores")
    execution = context.read("execucao_resumo")
    origins = context.read("receita_despesa_fontes")
    destinations = context.read("destinacao_fontes")
    sources = {
        "balanco": summary, "doadores": donors, "execucao": execution,
        "fontes": origins, "destino": destinations,
    }
    return Dre(
        candidato_id=context.candidate.id, ano=int(context.year),
        disponibilidade={name: frame is not None and not frame.empty for name, frame in sources.items()},
        balanco=_balanco(summary), doadores=_doadores(donors, filters),
        execucao=_execucao(execution, filters, api_key), recursos=_recursos(origins, destinations, filters),
    )
