from __future__ import annotations

from typing import Annotated

import pandas as pd
from fastapi import APIRouter, Query
from shapely.geometry import mapping

from eleitoral.backend import belo_horizonte, neighborhood_elections, spatial, voting

from .common import CodigoMunicipio, SelectedCandidate, geo_reference, integer, label, municipal_name, number, upstream
from .models import (
    BairroVotos, Concentracao, ConcentracaoMunicipal, Eleicao, GeoJSON, Municipio, Nivel, PoligonoEleitoral,
    Regionalizacao, ResumoBairros, Territorio, TerritorioMunicipal, UnidadeEleitoral,
)


router = APIRouter(tags=["Território"])


@router.get("/geografia/municipios")
def municipios(mesorregiao: Annotated[str | None, Query(max_length=100)] = None) -> list[Municipio]:
    _, tse, names, regions = geo_reference()
    region_names = regions.drop_duplicates("codigo_ibge").set_index("codigo_ibge")["mesorregiao_nome"]
    tse_codes = tse.drop_duplicates("codigo_ibge").set_index("codigo_ibge")["codigo_tse"]
    return [
        Municipio(
            id=str(row.codigo_ibge), nome=str(row.nome), codigo_tse=label(tse_codes.get(row.codigo_ibge)),
            mesorregiao=label(region_names.get(row.codigo_ibge)),
        )
        for row in names.sort_values("nome").itertuples(index=False)
        if mesorregiao is None or label(region_names.get(row.codigo_ibge)) == mesorregiao
    ]


@router.get("/geografia/malhas/{nivel}")
def malha(nivel: Regionalizacao) -> GeoJSON:
    geo, _, names, _ = geo_reference()
    if nivel == "mesorregioes":
        features = geo.get("mesoregions", {}).get("features", [])
        properties = [
            {"id": voting._normalized_name(feature["properties"]["id"]), "nome": feature["properties"]["id"]}
            for feature in features
        ]
    else:
        features = geo["features"]
        by_code = names.drop_duplicates("codigo_ibge").set_index("codigo_ibge")["nome"]
        properties = [
            {"id": str(feature["properties"]["id"]), "nome": label(by_code.get(feature["properties"]["id"]))}
            for feature in features
        ]
    return GeoJSON(features=[
        {"properties": props, "geometry": feature["geometry"]}
        for feature, props in zip(features, properties)
    ])


@router.get("/candidatos/{candidato_id}/{ano}/territorio")
def territorio(
    context: SelectedCandidate, nivel: Nivel = "municipio", eleicao: Eleicao = "2026",
) -> Territorio:
    votes = context.read("votos_municipio") if eleicao != "projecao-2030" else None
    diagnostic = context.read("diagnostico_geral") if eleicao == "projecao-2030" else None
    source = diagnostic if eleicao == "projecao-2030" else votes
    if source is None or source.empty:
        return Territorio(nivel=nivel, eleicao=eleicao, disponivel=False, unidades=[])

    geo, tse, names, regions = geo_reference()
    kind = "votos_mesorregiao" if nivel == "mesorregiao" else "votos_municipio"
    units: list[UnidadeEleitoral] = []
    if eleicao == "2026":
        view = voting._territorial_map_view(votes, kind)
        prepared = voting.territorial_map_votes(view, kind, geo, tse, names)
        if prepared is not None:
            frame, _, _ = prepared
            units = [
                UnidadeEleitoral(
                    id=voting._normalized_name(row["nome"]) if nivel == "mesorregiao" else str(row["codigo_ibge"]),
                    nome=label(row["nome"]), votos=number(row["votos"]),
                )
                for row in frame.to_dict("records")
            ]
    else:
        reference = voting._municipal_reference(names, regions)
        if eleicao == "projecao-2030":
            frame = voting.projection_state_frame(diagnostic, kind, reference)
        else:
            frame = voting.historical_state_frame(votes, eleicao, kind, reference, tse)
        units = [
            UnidadeEleitoral(
                id=str(row["id"]), nome=label(row.get("nome")),
                votos=number(row.get("votos_base") if eleicao == "projecao-2030" else row.get("past")),
                votos_2026=number(row.get("votos_base") if eleicao == "projecao-2030" else row.get("current")),
                votos_validos=number(row.get("past_valid")), diferenca_pp=number(row.get("diff")),
                classe=label(row.get("class")), oportunidade_demografica=number(row.get("oportunidade_demografica")),
                similaridade=number(row.get("similaridade")),
            )
            for row in frame.to_dict("records")
        ]
    return Territorio(nivel=nivel, eleicao=eleicao, disponivel=bool(units), unidades=units)


@router.get("/candidatos/{candidato_id}/{ano}/concentracao")
def concentracao(context: SelectedCandidate) -> Concentracao:
    frame = voting._municipal_concentration_frame(context.read("votos_municipio"))

    def records(rows: pd.DataFrame) -> list[ConcentracaoMunicipal]:
        return [
            ConcentracaoMunicipal(
                municipio=row["nm_municipio"], rank=int(row["rank_municipio"]), votos=int(row["qt_votos"]),
                fracao_votos=float(row["pct_votos"]), votos_acumulados=int(row["votos_acumulados"]),
                fracao_acumulada=float(row["pct_acumulado"]), secoes_com_voto=integer(row.get("qt_secoes_com_voto")),
            )
            for row in rows.to_dict("records")
        ]

    return Concentracao(municipios=records(frame), marcos=records(voting._concentration_reference_rows(frame)))


def _mesh(code: str):
    boundary = spatial._municipality_geometry(code)
    if code == "3106200":
        mesh = belo_horizonte.load_bh_neighborhood_mesh()
        geo = {"features": [
            {"properties": {"id": str(row.id)}, "geometry": mapping(row.geometry)}
            for row in mesh.itertuples(index=False)
        ]}
        return "bairro", mesh, geo, boundary
    kind, mesh, code_column, label_column = spatial.municipality_mesh(code, allow_neighborhoods=False)
    mesh, geo = spatial.prepare_municipal_mesh(
        mesh, code, kind, code_column, label_column, boundary, candidate_neighborhood_details=True,
    )
    return kind, mesh, geo, boundary


def _current_polygons(votes: pd.DataFrame, code: str, kind: str, mesh: pd.DataFrame) -> list[PoligonoEleitoral]:
    if kind == "bairro":
        fields = {"cd_ibge_municipio", "cd_ibge_bairro", "cd_bairro", "nm_bairro", "qt_votos"}
        if not fields.issubset(votes.columns):
            return []
        mapped, details = belo_horizonte.bh_neighborhood_votes(mesh, votes)
        grouped = {
            str(code): [
                BairroVotos(id=str(row.cd_bairro), nome=label(row.nm_bairro), votos=number(row.qt_votos))
                for row in rows.itertuples(index=False)
            ]
            for code, rows in details.groupby("id")
        }
        return [
            PoligonoEleitoral(id=str(row.id), nome=label(row.name), votos=number(row.votes), bairros=grouped.get(str(row.id), []))
            for row in mapped.itertuples(index=False)
        ]

    rows, _ = spatial.municipality_vote_rows(votes, mesh, kind, code)
    if rows is None:
        return []
    totals, details = spatial.polygon_vote_totals(mesh, rows, winning_neighborhoods=True)
    mapped = mesh.assign(votos=totals)
    grouped = {
        str(polygon): [
            BairroVotos(id=str(row["cd_bairro"]), nome=label(row["_name"]), votos=number(row["qt_votos"]))
            for row in records.to_dict("records")
        ]
        for polygon, records in details.groupby("_code")
    }
    return [
        PoligonoEleitoral(
            id=str(row["id"]), nome=label(row.get("_tse_neighborhoods")) or label(row.get("_mesh_name")),
            votos=number(row["votos"]), bairros=grouped.get(str(row["id"]), []),
        )
        for row in mapped.to_dict("records")
    ]


def _history_polygons(votes: pd.DataFrame, code: str, year: str, mesh: pd.DataFrame) -> list[PoligonoEleitoral]:
    if voting.history_rows(votes, code, year) is None:
        return []
    if code == "3106200" and "cd_ibge_bairro" not in votes:
        return []
    grouped, details = neighborhood_elections.neighborhood_history(votes, code, year)
    mapped = mesh[["id"]].join(grouped, on="id")
    return [
        PoligonoEleitoral(
            id=str(row["id"]), votos=number(row["past"]), votos_2026=number(row["current"]),
            diferenca_pp=number(row["diff"]), classe=_history_class(number(row["diff"])),
            bairros=[
                BairroVotos(id=label(key[0]) or "", nome=label(key[1]), votos=number(item.past), votos_2026=number(item.current))
                for key, item in details.get(row["id"], pd.DataFrame()).iterrows()
            ],
        )
        for row in mapped.to_dict("records")
    ]


def _history_class(difference: float | None) -> str:
    if difference is None:
        return "Sem comparação"
    if abs(difference) <= 1e-9:
        return "Estabilidade"
    return "Aumento" if difference > 0 else "Queda"


def _bairro_metrics(votes: pd.DataFrame | None, code: str, election: Eleicao) -> tuple[ResumoBairros | None, list[BairroVotos]]:
    if votes is None or not {"cd_ibge_municipio", "nm_bairro"}.issubset(votes):
        return None, []
    year = "2026" if election == "projecao-2030" else election
    rows = (voting.history_rows(votes, code, year) if year in {"2018", "2022"}
            else votes.loc[spatial._numeric_code_strings(votes["cd_ibge_municipio"]).eq(code)].copy())
    if rows is None or rows.empty or "qt_votos" not in rows:
        return None, []
    rows["cd_ibge_municipio"] = code
    municipality, neighborhoods = voting.neighborhood_vote_summary(rows, code, year, votes)
    if municipality is None:
        return None, []
    ranking = voting.territory_ranking(rows, "nm_bairro", None).sort_values("qt_votos", ascending=False)
    amounts = {}
    if neighborhoods is not None:
        total, count, leader, leader_votes, leader_share = neighborhoods
        amounts = {"total_bairros": total, "bairros_com_votos": count,
                   "bairro_lider": leader if total > 0 else None,
                   "votos_bairro_lider": leader_votes if total > 0 else None,
                   "fracao_bairro_lider": leader_share if total > 0 else None}
    return ResumoBairros(total_municipio=municipality[0], fracao_votacao_candidato=municipality[1], **amounts), [
        BairroVotos(id=str(index), nome=str(row.territorio), votos=number(row.qt_votos))
        for index, row in enumerate(ranking.itertuples(index=False))
    ]


@router.get("/candidatos/{candidato_id}/{ano}/territorio/{codigo_ibge}")
def territorio_municipal(
    context: SelectedCandidate, codigo_ibge: CodigoMunicipio, eleicao: Eleicao = "2026",
) -> TerritorioMunicipal:
    _, _, names, _ = geo_reference()
    city = Municipio(id=codigo_ibge, nome=municipal_name(names, codigo_ibge))
    votes = context.read("votos_bairro")
    indicators, ranking = _bairro_metrics(votes, codigo_ibge, eleicao)
    available = votes is not None and not votes.empty
    if available and eleicao == "projecao-2030":
        diagnostic = context.read("diagnostico_geral_setor")
        prepared = upstream(
            lambda: neighborhood_elections.neighborhood_projection(votes, codigo_ibge, diagnostic),
            "projeção intramunicipal",
        )
        if prepared is not None:
            frame, geo, boundary = prepared
            return TerritorioMunicipal(
                municipio=city, granularidade="bairro" if codigo_ibge == "3106200" else "setor", eleicao=eleicao,
                disponivel=True, geojson=GeoJSON(**geo), contorno=mapping(boundary) if boundary is not None else None,
                resumo_bairros=indicators, ranking_bairros=ranking,
                unidades=[
                    PoligonoEleitoral(
                        id=str(row["setor"]), nome=label(row.get("name")), votos=number(row.get("votos_base")),
                        votos_2026=number(row.get("votes")), classe=label(row.get("classe_expansao")),
                        oportunidade_demografica=number(row.get("oportunidade_demografica")),
                        similaridade=number(row.get("similaridade")),
                    )
                    for row in frame.to_dict("records")
                ],
            )
    kind, mesh, geo, boundary = upstream(lambda: _mesh(codigo_ibge), "malha intramunicipal")
    units = []
    if available and not mesh.empty and eleicao == "2026":
        units = upstream(lambda: _current_polygons(votes, codigo_ibge, kind, mesh), "votos intramunicipais")
    elif available and not mesh.empty and eleicao in {"2018", "2022"}:
        units = upstream(lambda: _history_polygons(votes, codigo_ibge, eleicao, mesh), "histórico intramunicipal")
    return TerritorioMunicipal(
        municipio=city, granularidade=kind, eleicao=eleicao, disponivel=bool(units),
        geojson=GeoJSON(**geo), contorno=mapping(boundary) if boundary is not None else None, unidades=units,
        resumo_bairros=indicators, ranking_bairros=ranking,
    )
