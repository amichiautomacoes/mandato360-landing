"""Candidate queries scoped to the selected annual dataset."""

from dataclasses import dataclass, field
from pathlib import PurePosixPath

import pandas as pd

from . import hf_repository as repository
from .cache import cached_data
from .hf_repository import CargoDeputado


@dataclass(frozen=True)
class CandidateCatalog:
    _files: tuple[str, ...] = field(default=(), repr=False)
    cargo: CargoDeputado = CargoDeputado.ESTADUAL

    @classmethod
    def load(cls, cargo: CargoDeputado = CargoDeputado.ESTADUAL) -> 'CandidateCatalog':
        return cls(tuple(repository.data_files(cargo)), cargo)

    def candidates(self) -> list[dict[str, str]]:
        return repository.deputados_index(self._files, self.cargo)

    def select(self, selection: dict[str, str], *, strict_year: bool = False) -> 'CandidateData':
        files = repository.selected_deputado_files(
            self._files, selection, strict_year=strict_year, cargo=self.cargo,
        )
        return CandidateData(tuple(files))


@dataclass(frozen=True)
class CandidateData:
    _files: tuple[str, ...] = field(default=(), repr=False)

    @property
    def available(self) -> bool:
        return bool(self._files)

    def read(self, kind: str) -> pd.DataFrame | None:
        path = repository.file_by_kind(self._files, kind)
        if path is None:
            return None
        return repository.load_parquet(path, repository.load_env().get("HF_TOKEN"))

    @property
    def photo_available(self) -> bool:
        return self._photo_path() is not None

    def _photo_path(self) -> str | None:
        return next(
            (path for path in self._files if PurePosixPath(path).suffix.lower() in {".jpg", ".jpeg", ".png"}),
            None,
        )

    def photo(self) -> tuple[str, bytes] | None:
        path = self._photo_path()
        if path is None:
            return None
        mime = "image/png" if PurePosixPath(path).suffix.lower() == ".png" else "image/jpeg"
        return mime, _photo_bytes(path, repository.load_env().get("HF_TOKEN"))


@cached_data(max_entries=32)
def _photo_bytes(path: str, token: str | None) -> bytes:
    with repository.hf_filesystem(token).open(path, "rb") as photo:
        return photo.read()


def candidate_party(votes: pd.DataFrame | None) -> str | None:
    if votes is None:
        return None
    column = repository.first_existing_column(votes, ("sg_partido", "partido", "nm_partido", "nome_partido"))
    if column is None:
        return None
    parties = votes[column].dropna().astype(str).str.strip()
    parties = parties[~parties.str.lower().isin({"", "nan", "none", "<na>"})]
    return str(parties.iloc[0]) if not parties.empty else None


def candidate_total_votes(votes: pd.DataFrame | None) -> float | None:
    if votes is None or votes.empty or "qt_votos" not in votes:
        return None
    if "nivel_territorial" in votes:
        municipal = votes.loc[votes["nivel_territorial"].astype("string").str.strip().str.lower().eq("municipio")]
        if not municipal.empty:
            votes = municipal
    return float(pd.to_numeric(votes["qt_votos"], errors="coerce").fillna(0).sum())
