import "server-only";

export type Candidate = {
  id: string;
  nome: string;
  cargo: string;
  ano_referencia: number;
};

export type CandidateProfile = Candidate & {
  partido: string | null;
  total_votos: number | null;
  foto_disponivel: boolean;
};

type Coordinate = [number, number];
type Polygon = Coordinate[][];
export type Geometry =
  | { type: "Polygon"; coordinates: Polygon }
  | { type: "MultiPolygon"; coordinates: Polygon[] }
  | { type: "GeometryCollection"; geometries: Geometry[] }
  | { type: "Point" | "MultiPoint" | "LineString" | "MultiLineString"; coordinates: unknown[] };

export type GeoJSON = {
  features: { properties: { id: string; nome: string | null }; geometry: Geometry }[];
};

export type Option = { id: string; nome: string };
export type Municipality = Option & { mesorregiao: string | null };
export type ElectoralUnit = {
  id: string;
  nome: string | null;
  votos: number | null;
  votos_2026: number | null;
  votos_validos: number | null;
  diferenca_pp: number | null;
  classe: string | null;
  oportunidade_demografica: number | null;
  similaridade: number | null;
  referencia?: number | null;
  tem_diagnostico?: boolean;
};

export type Territory = { disponivel: boolean; unidades: ElectoralUnit[] };
export type LocalTerritory = Territory & {
  municipio: Municipality;
  granularidade: "bairro" | "setor" | null;
  geojson: GeoJSON;
  contorno: Geometry | null;
  unidades: (ElectoralUnit & { bairros: { id: string; nome: string | null; votos: number | null; votos_2026: number | null }[] })[];
  ranking_bairros?: { id: string; nome: string | null; votos: number | null }[];
  resumo_bairros?: {
    total_municipio: number; fracao_votacao_candidato: number | null;
    total_bairros: number | null; bairros_com_votos: number | null;
    bairro_lider: string | null; votos_bairro_lider: number | null; fracao_bairro_lider: number | null;
  } | null;
};

type ConcentrationRow = {
  municipio: string;
  rank: number;
  votos: number;
  fracao_votos: number;
  votos_acumulados: number;
  fracao_acumulada: number;
  secoes_com_voto: number | null;
};
export type Concentration = { marcos: ConcentrationRow[]; municipios: ConcentrationRow[] };

type Demographic = { dimensao: string; categoria: string; percentual: number | null };
export type Dna = {
  municipio: Municipality | null;
  votos_no_recorte: number | null;
  persona: string | null;
  resumo_perfil: string | null;
  confianca_persona: number | null;
  eleitor_ideal: Demographic[];
  distribuicao: Record<string, Demographic[]>;
  clusters: {
    id: string; classificacao: string; persona: string; motivo: string;
    votos: number; percentual: number; demografia: Demographic[];
  }[];
};

export type Expansion = { perfil: string; perfis_disponiveis: string[]; municipios: ElectoralUnit[]; metodologia: "stage09b" | "stage08c" };
export type LocalExpansion = {
  municipio: Municipality;
  perfis_disponiveis: string[];
  bairros_por_classe: Record<string, number>;
  disponivel: boolean;
  geojson: GeoJSON;
  contorno: Geometry | null;
  setores: ElectoralUnit[];
};

export type Decimal = string | null;
export type Dre = {
  disponibilidade: Record<string, boolean>;
  balanco: {
    receita_total: Decimal; receita_financeira: Decimal; receita_estimavel: Decimal;
    despesa_contratada: Decimal; despesa_paga: Decimal; resultado: Decimal;
    saldo_a_pagar: Decimal; comprometimento_pct: number | null;
    composicao_receita_pct: Record<string, string> | null; funil_disponivel: boolean;
  };
  doadores: {
    tipo: "imediato" | "originario"; top10: boolean; situacoes_disponiveis: string[];
    situacoes_no_recorte: string[]; maior_doador: string | null; valor_maior_doador: Decimal;
    concentracao_top10_pct: number | null; cobertura_pct: number | null;
    total_no_recorte: number | null; vinculos_pendentes: number | null;
    ranking: { rank: number; nome: string; valor_atribuido: Decimal; pct_receita_total: number | null; qt_receitas_vinculadas: number | null }[];
  };
  execucao: {
    recorte: string; grupos: Option[]; grupo_selecionado: string | null;
    total_contratado: Decimal; total_pago: Decimal; taxa_execucao_pct: Decimal;
    saldo_em_aberto: Decimal; defasagem_media_conhecida_dias: Decimal;
    saldo_liquido: Decimal; excesso_pago_conhecido: Decimal; contratado_sem_pagamento: Decimal;
    comparacao: { grupo: Option; total_contratado: Decimal; total_pago: Decimal }[];
    comparacao_omitidos: number; comparacao_recorte: "categoria" | "fornecedor";
  };
  recursos: {
    fontes_disponiveis: Option[];
    fontes: { id: string; nome: string; receita_total: Decimal; receita_financeira: Decimal; despesa_paga: Decimal; saldo_financeiro_observado: Decimal; taxa_utilizacao_financeira_pct: number | null }[];
    fontes_omitidas: number;
    destino: { fonte: string | null; descricao: string; valor_pago: Decimal; pct_total_pago: number | null }[];
  };
};

export type ImpactClass = {
  classe: string; municipios: number; fracao_dos_votos: number; municipio_lider: string | null;
  votos: number | null; votos_no_lider: number | null;
};
type ParliamentaryAction = {
  codigo_ibge: string; municipio: string; votos: number | null; valor_emendas: Decimal; reais_por_voto: Decimal; categoria: string;
};
export type Impact = {
  referencia_estadual_pct: number | null;
  forca_local: {
    codigo_ibge: string; municipio: string; votos: number | null;
    capital_local: number | null; participacao_pct: number | null; classe: string;
  }[];
  classes_forca_local: ImpactClass[];
  atuacao_parlamentar: ParliamentaryAction[];
  categorias_emendas: ImpactClass[];
  resumo_emendas: {
    reciprocidade: number; maior_beneficiado: string | null;
    valor_maior_beneficiado: Decimal; media_reais_por_voto: Decimal; votos_maior_beneficiado?: number | null;
  } | null;
};
export type LocalImpact = {
  municipio: Municipality;
  forca_local: {
    capital_local: number | null; participacao_pct: number | null; partido_prefeito: string | null; vinculo_prefeito: string | null;
    votos: number | null; ano_base_eleitos: number | null;
    vereadores: number | null; vereadores_aliados: number | null;
    eleitos: { nome: string | null; cargo: string | null; partido: string | null; vinculo: string | null; afinidade: number | null }[];
  } | null;
  atuacao_parlamentar: ParliamentaryAction | null;
  emendas: { finalidade: string; tipo_indicacao: string; indicacoes: number; valor_indicado: Decimal }[] | null;
};

export function candidateEndpoint(id: string, year: string | number) {
  return `candidatos/${encodeURIComponent(id)}/${year}`;
}

export function dashboardConfigured() {
  return Boolean(process.env.MANDATO360_API_URL?.trim() && process.env.MANDATO360_API_KEY?.trim());
}

export async function dashboardRequest(endpoint: string, query?: URLSearchParams) {
  const base = process.env.MANDATO360_API_URL?.trim();
  const key = process.env.MANDATO360_API_KEY?.trim();
  if (!base || !key) return null;

  try {
    const url = new URL(base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const path = url.pathname.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
    url.pathname = `${path}/api/v1/${endpoint}`;
    url.search = query?.toString() ?? "";
    url.hash = "";
    return await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return null;
  }
}

export async function dashboardData<T>(endpoint: string, query?: URLSearchParams): Promise<T | null> {
  const response = await dashboardRequest(endpoint, query);
  if (!response?.ok) return null;

  try {
    return await response.json() as T;
  } catch {
    return null;
  }
}
