from __future__ import annotations

import pandas as pd
from fastapi import APIRouter

from eleitoral.backend import political_impact as rules
from eleitoral.backend.finance import _decimal

from .common import CodigoMunicipio, SelectedCandidate, geo_reference, integer, label, municipal_name, number
from .models import (
    AcaoParlamentar, DetalheEmenda, DetalheForcaLocal, Eleito, ForcaLocal, Impacto, ImpactoMunicipal, Municipio,
    ResumoClasse, ResumoEmendas,
)


router = APIRouter(tags=["Impacto Político"])


def _acoes(context: SelectedCandidate, votes: pd.DataFrame | None, tse: pd.DataFrame, names: pd.DataFrame, regions: pd.DataFrame):
    amendments = context.read("emendas_legislativa")
    if amendments is not None and not amendments.empty and "cd_ibge_municipio" not in amendments:
        amendments = rules.match_amendment_municipalities(amendments, tse)
    return rules.parliamentary_action(votes, amendments, tse, names, regions), amendments


def _acao(row: dict) -> AcaoParlamentar:
    return AcaoParlamentar(
        codigo_ibge=str(row["codigo_ibge"]), municipio=str(row["municipio_exibicao"]),
        votos=integer(row["qt_votos"]), valor_emendas=_decimal(row["valor_emendas"]),
        reais_por_voto=_decimal(row["indice_retorno"]), categoria=str(row["categoria_coerencia"]),
    )


@router.get("/candidatos/{candidato_id}/{ano}/impacto")
def impacto(context: SelectedCandidate) -> Impacto:
    _, tse, names, regions = geo_reference()
    votes = context.read("votos_municipio")
    local, share, classes = rules.political_strength(context.read("capital_local"), votes, tse, names)
    action, _ = _acoes(context, votes, tse, names, regions)
    summary = None
    categories = []
    if not action.empty:
        reciprocity, average, biggest = rules.parliamentary_kpis(action)
        summary = ResumoEmendas(
            reciprocidade=reciprocity, media_reais_por_voto=_decimal(average),
            maior_beneficiado=label(biggest.get("municipio_exibicao")) if biggest is not None else None,
            valor_maior_beneficiado=_decimal(biggest.get("valor_emendas")) if biggest is not None else None,
            votos_maior_beneficiado=integer(biggest.get("qt_votos")) if biggest is not None else None,
        )
        categories = [
            ResumoClasse(classe=name, municipios=count, fracao_dos_votos=fraction)
            for name, (count, fraction) in rules.parliamentary_class_summary(action).items()
        ]

    return Impacto(
        referencia_estadual_pct=number(share), resumo_emendas=summary, categorias_emendas=categories,
        forca_local=[
            ForcaLocal(
                codigo_ibge=str(row["codigo_ibge"]), municipio=str(row["municipio"]), votos=integer(row["qt_votos"]),
                capital_local=number(row["capital_local_0a100"]), participacao_pct=number(row["pct_market_share"]),
                classe=str(row["classe_forca_local"]),
            )
            for row in local.to_dict("records")
        ],
        classes_forca_local=[
            ResumoClasse(
                classe=row["classification"], municipios=row["municipalities"], fracao_dos_votos=row["vote_share"],
                votos=integer(row["votes"]), municipio_lider=row["leader"], votos_no_lider=integer(row["leader_votes"]),
            )
            for row in classes
        ],
        atuacao_parlamentar=[_acao(row) for row in action.to_dict("records")],
    )


@router.get("/candidatos/{candidato_id}/{ano}/impacto/{codigo_ibge}")
def impacto_municipal(context: SelectedCandidate, codigo_ibge: CodigoMunicipio) -> ImpactoMunicipal:
    _, tse, names, regions = geo_reference()
    name = municipal_name(names, codigo_ibge)
    city = Municipio(id=codigo_ibge, nome=name)
    votes = context.read("votos_municipio")
    local = rules.municipal_political_detail(name, context.year, context.read("capital_local"), votes)
    detail = None
    if local is not None:
        capital, local_votes, share = local
        elected = rules.municipal_elected(context.read("afinidade_eleitos"), name, capital)
        detail = DetalheForcaLocal(
            votos=integer(local_votes), participacao_pct=number(share), capital_local=number(capital.get("capital_local_0a100")),
            partido_prefeito=label(capital.get("sg_partido_prefeito_2024")), vinculo_prefeito=label(capital.get("vinculo_prefeito")),
            vereadores=integer(capital.get("qt_vereadores_camara")), vereadores_aliados=integer(capital.get("qt_vereadores_aliados")),
            ano_base_eleitos=integer(capital.get("ano_base_eleitos")),
            eleitos=[
                Eleito(
                    cargo=label(row["cargo_eleito"]), nome=label(row["nm_eleito"]), partido=label(row["sg_partido_eleito"]),
                    vinculo=label(row["vinculo_politico"]), afinidade=number(row["afinidade_eleito_0a100"]),
                )
                for row in elected.to_dict("records")
            ],
        )

    action, amendments = _acoes(context, votes, tse, names, regions)
    city_action = action.loc[action["codigo_ibge"].astype("string").eq(codigo_ibge)] if not action.empty else action
    summary = rules.municipality_amendments(amendments, codigo_ibge)
    return ImpactoMunicipal(
        municipio=city, forca_local=detail, atuacao_parlamentar=_acao(city_action.iloc[0].to_dict()) if not city_action.empty else None,
        emendas=[
            DetalheEmenda(
                finalidade=row["funcao_descricao"], tipo_indicacao=row["tipo_indicacao"],
                indicacoes=int(row["indicacoes"]), valor_indicado=_decimal(row["valor_indicado"]),
            )
            for row in summary.to_dict("records")
        ] if summary is not None else None,
    )
