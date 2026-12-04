from __future__ import annotations

from typing import Annotated

import pandas as pd
from fastapi import APIRouter, HTTPException, Query
from shapely.geometry import mapping

from eleitoral.backend import dna as rules, sectors, spatial
from eleitoral.backend.candidates import candidate_total_votes
from eleitoral.backend.dna_profile import _has_profile_label, _icp_general_row

from .common import CodigoMunicipio, SelectedCandidate, geo_reference, label, municipal_name, number, upstream
from .models import (
    CLASSES_EXPANSAO, PERFIL_GERAL, Cluster, Demografia, Dna, Expansao, ExpansaoMunicipal,
    GeoJSON, Municipio, Oportunidade,
)


router = APIRouter(tags=["DNA Eleitoral"])
DIMENSIONS = ("genero", "idade", "escolaridade", "estado_civil")
DIMENSION_LABELS = {"Gênero": "genero", "Faixa etária": "idade", "Escolaridade": "escolaridade", "Estado civil": "estado_civil"}
Perfil = Annotated[str, Query(min_length=1, max_length=120)]


def _profiles(frame: pd.DataFrame | None) -> list[str]:
    values = {PERFIL_GERAL}
    if frame is not None and "cluster_strategy_label" in frame:
        values.update(value for value in map(label, frame["cluster_strategy_label"].unique()) if value)
    return [PERFIL_GERAL, *sorted(values - {PERFIL_GERAL})]


def _check_profile(profile: str, choices: list[str]) -> None:
    if profile not in choices:
        raise HTTPException(404, "Perfil de expansão indisponível para esta candidatura.")


@router.get("/candidatos/{candidato_id}/{ano}/dna")
def dna(
    context: SelectedCandidate, municipio: Annotated[str | None, Query(pattern=r"^[0-9]{7}$")] = None,
    mesorregiao: Annotated[str | None, Query(max_length=100)] = None,
) -> Dna:
    name = tse_code = ""
    city = None
    allowed_names: set[str] | None = None
    allowed_codes: set[str] = set()
    if municipio or mesorregiao:
        _, tse, names, regions = geo_reference()
        if mesorregiao:
            codes = regions.loc[regions["mesorregiao_nome"].map(rules._name).eq(rules._name(mesorregiao)), "codigo_ibge"].astype(str)
            allowed_names = set(names.loc[names["codigo_ibge"].astype(str).isin(codes), "nome"].map(rules._name))
            allowed_codes = set(tse.loc[tse["codigo_ibge"].astype(str).isin(codes), "codigo_tse"].map(rules._code)) - {""}
        if municipio:
            name = municipal_name(names, municipio)
            codes = tse.loc[tse["codigo_ibge"].astype("string").eq(municipio), "codigo_tse"]
            tse_code = label(codes.iloc[0]) if not codes.empty else None
            city = Municipio(id=municipio, nome=name, codigo_tse=tse_code)

    icp = context.read("icp_geral")
    summary = _icp_general_row(icp).iloc[0] if icp is not None and not icp.empty else {}
    ideal = []
    distributions: dict[str, list[Demografia]] = {}
    for dimension in DIMENSIONS:
        category = label(summary.get(f"{dimension}_principal"))
        if category and _has_profile_label(category):
            ideal.append(Demografia(
                dimensao=dimension, categoria=category, percentual=number(summary.get(f"pct_{dimension}_principal")),
            ))
        source = rules.regional_scope(context.read(dimension), allowed_names, allowed_codes)
        distribution = pd.DataFrame()
        if source is not None and not source.empty:
            distribution = rules._distribution(rules._filter_municipality(source, tse_code or "", name), f"pct_{dimension}_")
        distributions[dimension] = [
            Demografia(dimensao=dimension, categoria=row["categoria"], percentual=number(row["percentual"]))
            for row in distribution.to_dict("records")
        ]

    scoped_votes = rules.regional_scope(context.read("votos_municipio"), allowed_names, allowed_codes)
    return Dna(
        candidato_id=context.candidate.id, ano=int(context.year), municipio=city,
        votos_no_recorte=number(candidate_total_votes(
            rules._filter_municipality(scoped_votes, tse_code or "", name) if scoped_votes is not None else None,
        )),
        persona=label(summary.get("persona_executiva")), resumo_perfil=label(summary.get("perfil_resumo")),
        confianca_persona=number(summary.get("confianca_persona")),
        eleitor_ideal=ideal, distribuicao=distributions,
        clusters=[
            Cluster(
                id=item["id"], classificacao=item["classification"], persona=item["persona"], motivo=item["reason"],
                votos=item["votes"], percentual=item["share"],
                demografia=[
                    Demografia(dimensao=DIMENSION_LABELS.get(dimension, dimension), categoria=category, percentual=number(pct))
                    for dimension, category, pct in item["demographics"]
                ],
            )
            for item in rules._cluster_profiles(context.read("icp_clusters"))
        ],
    )


@router.get("/candidatos/{candidato_id}/{ano}/dna/expansao")
def expansao(context: SelectedCandidate, perfil: Perfil = PERFIL_GERAL) -> Expansao:
    diagnostic = context.read("diagnostico_geral")
    if diagnostic is not None:
        methodology = "stage09b"
        clusters = context.read("icp_clusters")
        profiles = _profiles(clusters)
        _check_profile(perfil, profiles)
        data = diagnostic if perfil == PERFIL_GERAL else context.read("diagnostico_clusters")
        frame = rules._diagnostic_city_frame(data, clusters, perfil)
    else:
        methodology = "stage08c"
        general = context.read("potencial_geral")
        clusters = context.read("potencial_clusters")
        profiles = _profiles(clusters)
        _check_profile(perfil, profiles)
        census = rules._census_area_profiles(
            context.read("censo_genero"), context.read("censo_idade"), context.read("censo_escolaridade"),
        )
        selected = general if perfil == PERFIL_GERAL else clusters
        frame = rules._expansion_city_frame(
            general if general is not None else pd.DataFrame(),
            selected if selected is not None else pd.DataFrame(), perfil, census,
        )

    if frame.empty:
        return Expansao(perfil=perfil, perfis_disponiveis=profiles, metodologia=methodology, municipios=[])

    _, _, names, _ = geo_reference()
    municipalities = names[["codigo_ibge", "nome"]].drop_duplicates("codigo_ibge").merge(
        frame, how="left", on="codigo_ibge", indicator=True,
    )
    return Expansao(
        perfil=perfil, perfis_disponiveis=profiles, metodologia=methodology,
        municipios=[
            Oportunidade(
                id=str(row["codigo_ibge"]), nome=label(row["nome"]), votos=number(row.get("votos_base")),
                classe=label(row.get("classe_expansao")) or "CINZA",
                oportunidade_demografica=number(row.get("oportunidade_demografica")),
                similaridade=number(row.get("similaridade")), referencia=number(row.get("reference")),
                tem_diagnostico=row["_merge"] == "both",
            )
            for row in municipalities.to_dict("records")
        ],
    )


@router.get("/candidatos/{candidato_id}/{ano}/dna/expansao/{codigo_ibge}")
def expansao_municipal(context: SelectedCandidate, codigo_ibge: CodigoMunicipio, perfil: Perfil = PERFIL_GERAL) -> ExpansaoMunicipal:
    _, _, names, _ = geo_reference()
    city = Municipio(id=codigo_ibge, nome=municipal_name(names, codigo_ibge))
    clusters = context.read("diagnostico_clusters_setor")
    profiles = _profiles(clusters)
    _check_profile(perfil, profiles)
    diagnostic = context.read("diagnostico_geral_setor") if perfil == PERFIL_GERAL else clusters
    _, prepared = upstream(
        lambda: sectors.municipal_opportunities(codigo_ibge, diagnostic, perfil), "oportunidades setoriais",
    )
    if prepared is None:
        return ExpansaoMunicipal(municipio=city, perfil=perfil, perfis_disponiveis=profiles, disponivel=False)

    frame, links, counts, geo, boundary, has_diagnostic = prepared
    names = spatial._sector_tse_neighborhood_names(
        frame[["setor"]].rename(columns={"setor": "id"}), codigo_ibge, crosswalk=links,
    )
    frame = frame.assign(nomes_bairros=names)
    return ExpansaoMunicipal(
        municipio=city, perfil=perfil, perfis_disponiveis=profiles, disponivel=has_diagnostic,
        bairros_por_classe={key: int(counts.get(key, 0)) for key in CLASSES_EXPANSAO},
        geojson=GeoJSON(**geo), contorno=mapping(boundary) if boundary is not None else None,
        setores=[
            Oportunidade(
                id=str(row["setor"]), nome=label(row["nomes_bairros"]), votos=number(row.get("votos_base")),
                classe=label(row.get("classe_expansao")) or "CINZA",
                oportunidade_demografica=number(row.get("oportunidade_demografica")),
                similaridade=number(row.get("similaridade")), referencia=number(row.get("reference")),
                tem_diagnostico=bool(row["_has_diagnostic"]),
            )
            for row in frame.to_dict("records")
        ],
    )
