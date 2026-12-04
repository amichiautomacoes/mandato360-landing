from fastapi import APIRouter, HTTPException, Response

from eleitoral.backend.candidates import candidate_party, candidate_total_votes

from .common import Catalog, SelectedCandidate, candidate_list, integer, upstream
from .models import Candidato, PerfilCandidato


router = APIRouter(tags=["Candidatos"])


@router.get("/candidatos")
def candidatos(catalog: Catalog) -> list[Candidato]:
    return candidate_list(catalog)


@router.get("/candidatos/{candidato_id}/{ano}")
def perfil(context: SelectedCandidate) -> PerfilCandidato:
    votes = context.read("votos_municipio")
    return PerfilCandidato(
        **context.candidate.model_dump(), ano=int(context.year), partido=candidate_party(votes),
        total_votos=integer(candidate_total_votes(votes)), foto_disponivel=context.source.photo_available,
    )


@router.get(
    "/candidatos/{candidato_id}/{ano}/foto", response_class=Response,
    responses={200: {"content": {"image/png": {}, "image/jpeg": {}}}},
)
def foto(context: SelectedCandidate) -> Response:
    picture = upstream(context.source.photo, "foto da candidatura")
    if picture is None:
        raise HTTPException(404, "Foto indisponível.")
    mime, payload = picture
    return Response(content=payload, media_type=mime)
