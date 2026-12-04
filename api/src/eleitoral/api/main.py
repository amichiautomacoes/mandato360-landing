from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware

from . import catalog, dna, dre, impact, territory
from .common import require_api_key


app = FastAPI(
    title="Mandato360",
    version="0.1.0",
    description="API de leitura de indicadores eleitorais, financeiros e territoriais de Minas Gerais.",
)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def private_data(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/v1/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/health", tags=["Operação"])
def health() -> dict[str, str]:
    return {"status": "ok"}


api = APIRouter(
    prefix="/api/v1",
    dependencies=[Depends(require_api_key)],
    responses={
        401: {"description": "Credencial de integração ausente ou inválida."},
        503: {"description": "Fonte de dados ou configuração temporariamente indisponível."},
    },
)

for resource in (catalog, dre, territory, dna, impact):
    api.include_router(resource.router)

app.include_router(api)
