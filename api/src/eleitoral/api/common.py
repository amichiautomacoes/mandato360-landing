from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass
from hmac import compare_digest
from math import isfinite
from typing import Annotated

import pandas as pd
from fastapi import Depends, HTTPException, Path, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from eleitoral.backend import geography
from eleitoral.backend.candidates import CandidateCatalog, CandidateData
from eleitoral.backend.hf_repository import CargoDeputado, load_env

from .models import Candidato


logger = logging.getLogger(__name__)
bearer = HTTPBearer(auto_error=False, scheme_name="Mandato360Bearer")

CodigoMunicipio = Annotated[str, Path(pattern=r"^[0-9]{7}$", description="Código IBGE de sete dígitos")]
FEDERAL_ID_PREFIX = f"{CargoDeputado.FEDERAL}:"


def require_api_key(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(bearer)],
) -> str:
    expected = load_env().get("MANDATO360_API_KEY")
    if not expected:
        raise HTTPException(503, "Autenticação da API indisponível.")
    if credentials is None or not compare_digest(credentials.credentials.encode(), expected.encode()):
        raise HTTPException(401, "Credencial inválida.", headers={"WWW-Authenticate": "Bearer"})
    return expected


def upstream[T](operation: Callable[[], T], resource: str) -> T:
    try:
        return operation()
    except Exception as exc:
        logger.warning("Falha na fonte de %s (%s)", resource, type(exc).__name__)
        raise HTTPException(503, "Fonte de dados temporariamente indisponível.") from exc


def get_catalog(cargo: CargoDeputado = CargoDeputado.ESTADUAL) -> CandidateCatalog:
    return upstream(lambda: CandidateCatalog.load(cargo), "candidaturas")


Catalog = Annotated[CandidateCatalog, Depends(get_catalog)]


def candidate_list(catalog: CandidateCatalog) -> list[Candidato]:
    prefix = FEDERAL_ID_PREFIX if catalog.cargo == CargoDeputado.FEDERAL else ""
    return [
        Candidato(
            id=prefix + row["Pasta"], nome=row["Nome"], cargo=row["Cargo"], ano_referencia=int(row["Ano"]),
        )
        for row in catalog.candidates()
    ]


@dataclass(frozen=True)
class CandidateContext:
    candidate: Candidato
    year: str
    source: CandidateData

    def read(self, kind: str) -> pd.DataFrame | None:
        return upstream(lambda: self.source.read(kind), kind)


def get_candidate(
    candidato_id: Annotated[str, Path(min_length=1, max_length=180)],
    ano: Annotated[str, Path(pattern=r"^[0-9]{4}$", description="Ano da pasta da candidatura")],
) -> CandidateContext:
    cargo = CargoDeputado.FEDERAL if candidato_id.startswith(FEDERAL_ID_PREFIX) else CargoDeputado.ESTADUAL
    catalog = get_catalog(cargo)
    candidate = next((item for item in candidate_list(catalog) if item.id == candidato_id), None)
    if candidate is None:
        raise HTTPException(404, "Candidato não encontrado.")
    folder = candidate.id.removeprefix(FEDERAL_ID_PREFIX)
    data = catalog.select({"pasta": folder, "nome": candidate.nome, "cargo": candidate.cargo, "ano": ano}, strict_year=True)
    if not data.available:
        raise HTTPException(404, "Candidatura indisponível para o ano solicitado.")
    return CandidateContext(candidate, ano, data)


SelectedCandidate = Annotated[CandidateContext, Depends(get_candidate)]


def geo_reference() -> tuple[dict, pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    geo, tse, municipalities, regions = upstream(geography.load_geo_reference, "geografia de Minas Gerais")
    if not geo or tse is None or municipalities is None or regions is None:
        raise HTTPException(503, "Referência territorial indisponível.")
    return geo, tse, municipalities, regions


def municipal_name(municipalities: pd.DataFrame, code: str) -> str:
    names = municipalities.loc[municipalities["codigo_ibge"].astype("string").eq(code), "nome"]
    if names.empty:
        raise HTTPException(404, "Município não encontrado.")
    return str(names.iloc[0])


def number(value: object) -> float | None:
    try:
        parsed = float(value)
    except (ValueError, TypeError, OverflowError):
        return None
    return parsed if isfinite(parsed) else None


def integer(value: object) -> int | None:
    parsed = number(value)
    return int(parsed) if parsed is not None and parsed.is_integer() else None


def label(value: object) -> str | None:
    if pd.isna(value):
        return None
    return str(value).strip() or None
