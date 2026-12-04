from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


Eleicao = Literal["2018", "2022", "2026", "projecao-2030"]
Nivel = Literal["municipio", "mesorregiao"]
Regionalizacao = Literal["municipios", "mesorregioes"]
TipoDoador = Literal["imediato", "originario"]
RecorteDestino = Literal["categoria", "fornecedor"]
RecorteExecucao = Literal["global", "categoria", "fornecedor"]
PERFIL_GERAL = "ELEITOR IDEAL"
CLASSES_EXPANSAO = ("AZUL", "VERDE", "AMARELO", "CINZA")


class Candidato(BaseModel):
    id: str
    nome: str
    cargo: str
    ano_referencia: int


class PerfilCandidato(Candidato):
    ano: int
    partido: str | None = None
    total_votos: int | None = None
    foto_disponivel: bool


class Balanco(BaseModel):
    receita_total: Decimal | None
    receita_financeira: Decimal | None
    receita_estimavel: Decimal | None
    despesa_contratada: Decimal | None
    despesa_paga: Decimal | None
    resultado: Decimal | None
    saldo_a_pagar: Decimal | None
    comprometimento_pct: float | None
    composicao_receita_pct: dict[str, Decimal] | None
    funil_disponivel: bool


class Doador(BaseModel):
    rank: int
    nome: str
    valor_atribuido: Decimal | None
    pct_receita_total: float | None
    qt_receitas_vinculadas: int | None


class Doadores(BaseModel):
    tipo: TipoDoador
    top10: bool
    situacoes_disponiveis: list[str]
    situacoes_no_recorte: list[str]
    vinculos_pendentes: int | None
    maior_doador: str | None
    valor_maior_doador: Decimal | None
    concentracao_top10_pct: float | None
    cobertura_pct: float | None
    total_no_recorte: int | None
    ranking: list[Doador]


class Opcao(BaseModel):
    id: str
    nome: str


class ComparacaoExecucao(BaseModel):
    grupo: Opcao
    total_contratado: Decimal
    total_pago: Decimal


class Execucao(BaseModel):
    recorte: RecorteExecucao
    grupos: list[Opcao]
    grupo_selecionado: str | None
    total_contratado: Decimal | None
    total_pago: Decimal | None
    taxa_execucao_pct: Decimal | None
    saldo_em_aberto: Decimal | None
    saldo_liquido: Decimal | None
    excesso_pago_conhecido: Decimal | None
    contratado_sem_pagamento: Decimal | None
    defasagem_media_conhecida_dias: Decimal | None
    comparacao_recorte: RecorteDestino
    comparacao: list[ComparacaoExecucao]
    comparacao_omitidos: int


class Fonte(BaseModel):
    id: str
    nome: str
    receita_total: Decimal
    receita_financeira: Decimal | None
    despesa_paga: Decimal
    saldo_financeiro_observado: Decimal | None
    taxa_utilizacao_financeira_pct: float | None


class Destino(BaseModel):
    fonte: str | None
    descricao: str
    valor_pago: Decimal | None
    pct_total_pago: float | None


class Recursos(BaseModel):
    fontes_disponiveis: list[Opcao]
    fontes: list[Fonte]
    fontes_omitidas: int
    recorte_destino: RecorteDestino
    destino: list[Destino]


class Dre(BaseModel):
    candidato_id: str
    ano: int
    disponibilidade: dict[str, bool]
    balanco: Balanco
    doadores: Doadores
    execucao: Execucao
    recursos: Recursos


class GeometriaComCoordenadas(BaseModel):
    type: Literal["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"]
    coordinates: list


class ColecaoDeGeometrias(BaseModel):
    type: Literal["GeometryCollection"]
    geometries: list[GeometriaComCoordenadas | ColecaoDeGeometrias]


Geometria = GeometriaComCoordenadas | ColecaoDeGeometrias


class Propriedades(BaseModel):
    id: str
    nome: str | None = None


class Feature(BaseModel):
    type: Literal["Feature"] = "Feature"
    properties: Propriedades
    geometry: Geometria


class GeoJSON(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[Feature] = Field(default_factory=list)


class Municipio(Opcao):
    codigo_tse: str | None = None
    mesorregiao: str | None = None


class UnidadeEleitoral(BaseModel):
    id: str
    nome: str | None = None
    votos: float | None = None
    votos_2026: float | None = None
    votos_validos: float | None = None
    diferenca_pp: float | None = None
    classe: str | None = None
    oportunidade_demografica: float | None = None
    similaridade: float | None = None


class Territorio(BaseModel):
    nivel: Nivel
    eleicao: Eleicao
    disponivel: bool
    unidades: list[UnidadeEleitoral]


class BairroVotos(BaseModel):
    id: str
    nome: str | None = None
    votos: float | None = None
    votos_2026: float | None = None


class PoligonoEleitoral(UnidadeEleitoral):
    bairros: list[BairroVotos] = Field(default_factory=list)


class ResumoBairros(BaseModel):
    total_municipio: float
    fracao_votacao_candidato: float | None
    total_bairros: float | None = None
    bairros_com_votos: int | None = None
    bairro_lider: str | None = None
    votos_bairro_lider: float | None = None
    fracao_bairro_lider: float | None = None


class TerritorioMunicipal(BaseModel):
    municipio: Municipio
    granularidade: Literal["bairro", "setor"] | None = None
    eleicao: Eleicao
    disponivel: bool
    geojson: GeoJSON = Field(default_factory=GeoJSON)
    contorno: Geometria | None = None
    unidades: list[PoligonoEleitoral] = Field(default_factory=list)
    resumo_bairros: ResumoBairros | None = None
    ranking_bairros: list[BairroVotos] = Field(default_factory=list)


class ConcentracaoMunicipal(BaseModel):
    municipio: str
    rank: int
    votos: int
    fracao_votos: float
    votos_acumulados: int
    fracao_acumulada: float
    secoes_com_voto: int | None = None


class Concentracao(BaseModel):
    municipios: list[ConcentracaoMunicipal]
    marcos: list[ConcentracaoMunicipal]


class Demografia(BaseModel):
    dimensao: str
    categoria: str
    percentual: float | None = None


class Cluster(BaseModel):
    id: str
    classificacao: str
    persona: str
    motivo: str
    votos: float
    percentual: float
    demografia: list[Demografia]


class Dna(BaseModel):
    candidato_id: str
    ano: int
    municipio: Municipio | None = None
    votos_no_recorte: float | None
    persona: str | None
    resumo_perfil: str | None
    confianca_persona: float | None
    eleitor_ideal: list[Demografia]
    clusters: list[Cluster]
    distribuicao: dict[str, list[Demografia]]


class Oportunidade(UnidadeEleitoral):
    referencia: float | None = None
    tem_diagnostico: bool = True


class Expansao(BaseModel):
    perfil: str
    perfis_disponiveis: list[str]
    metodologia: Literal["stage09b", "stage08c"]
    municipios: list[Oportunidade]


class ExpansaoMunicipal(BaseModel):
    municipio: Municipio
    perfil: str
    perfis_disponiveis: list[str]
    disponivel: bool
    bairros_por_classe: dict[str, int] = Field(default_factory=dict)
    geojson: GeoJSON = Field(default_factory=GeoJSON)
    contorno: Geometria | None = None
    setores: list[Oportunidade] = Field(default_factory=list)


class ForcaLocal(BaseModel):
    codigo_ibge: str
    municipio: str
    votos: int | None
    capital_local: float | None
    participacao_pct: float | None
    classe: str


class ResumoClasse(BaseModel):
    classe: str
    municipios: int
    fracao_dos_votos: float
    votos: int | None = None
    municipio_lider: str | None = None
    votos_no_lider: int | None = None


class AcaoParlamentar(BaseModel):
    codigo_ibge: str
    municipio: str
    votos: int | None
    valor_emendas: Decimal | None
    reais_por_voto: Decimal | None
    categoria: str


class ResumoEmendas(BaseModel):
    reciprocidade: float
    maior_beneficiado: str | None
    valor_maior_beneficiado: Decimal | None
    votos_maior_beneficiado: int | None = None
    media_reais_por_voto: Decimal | None


class Impacto(BaseModel):
    referencia_estadual_pct: float | None
    forca_local: list[ForcaLocal]
    classes_forca_local: list[ResumoClasse]
    atuacao_parlamentar: list[AcaoParlamentar]
    categorias_emendas: list[ResumoClasse]
    resumo_emendas: ResumoEmendas | None


class Eleito(BaseModel):
    cargo: str | None
    nome: str | None
    partido: str | None
    vinculo: str | None
    afinidade: float | None


class DetalheForcaLocal(BaseModel):
    votos: int | None
    participacao_pct: float | None
    capital_local: float | None
    partido_prefeito: str | None
    vinculo_prefeito: str | None
    vereadores: int | None
    vereadores_aliados: int | None
    ano_base_eleitos: int | None
    eleitos: list[Eleito]


class DetalheEmenda(BaseModel):
    finalidade: str
    tipo_indicacao: str
    indicacoes: int
    valor_indicado: Decimal | None


class ImpactoMunicipal(BaseModel):
    municipio: Municipio
    forca_local: DetalheForcaLocal | None
    atuacao_parlamentar: AcaoParlamentar | None
    emendas: list[DetalheEmenda] | None
