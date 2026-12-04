import { dashboardData, type ElectoralUnit, type LocalTerritory, type Municipality, type Territory } from "@/lib/dashboard-api";

import { decimalText, numberText } from "./dashboard-state";
import type { MapMark } from "./territory-map";
import { chartColors, sequentialColors } from "./chart-theme";

export const elections = [
  { id: "2018", nome: "2018" }, { id: "2022", nome: "2022" }, { id: "2026", nome: "2026" },
  { id: "projecao-2030", nome: "Projeção 2030" },
] as const;

export type Election = (typeof elections)[number]["id"];
export type Level = "municipio" | "mesorregiao";

export const historyColors: Record<string, string> = {
  Aumento: chartColors.above, Estabilidade: chartColors.midpoint, Queda: chartColors.below, "Sem comparação": chartColors.other,
};

export const opportunityClasses: Record<string, { label: string; color: string }> = {
  AZUL: { label: "Proteger a base", color: chartColors.data },
  VERDE: { label: "Oportunidade alta", color: chartColors.positive },
  AMARELO: { label: "Potencial a desenvolver", color: chartColors.warning },
  CINZA: { label: "Sem potencial", color: chartColors.other },
};

export function electionValue(raw: string): Election {
  return elections.find(({ id }) => id === raw)?.id ?? "2026";
}

export function knownVotes(units: ElectoralUnit[]) {
  return units.filter(({ votos }) => votos != null).sort((a, b) => (b.votos ?? 0) - (a.votos ?? 0));
}

export function totalVotes(rows: { votos: number | null }[]) {
  const known = rows.filter(({ votos }) => votos != null);
  return known.length ? known.reduce((sum, { votos }) => sum + (votos ?? 0), 0) : null;
}

export function regionId(name: string | null) {
  return (name ?? "").trim().normalize("NFKD").replace(/\p{M}/gu, "").toUpperCase().replace(/\s+/g, " ");
}

export async function municipalities() {
  return await dashboardData<Municipality[]>("geografia/municipios") ?? [];
}

export function statewideVotes(endpoint: string, nivel: Level, eleicao: Election) {
  return dashboardData<Territory>(`${endpoint}/territorio`, new URLSearchParams({ nivel, eleicao }));
}

export function municipalVotes(endpoint: string, code: string, eleicao: Election) {
  return dashboardData<LocalTerritory>(`${endpoint}/territorio/${code}`, new URLSearchParams({ eleicao }));
}

export function opportunityMark(unit: ElectoralUnit): MapMark {
  const classification = opportunityClasses[unit.classe ?? "CINZA"] ?? opportunityClasses.CINZA;
  return {
    color: classification?.color ?? chartColors.other,
    name: unit.nome,
    detail: [
      classification?.label ?? "Sem diagnóstico",
      `Votos nos setores associados: ${numberText(unit.votos)}`,
      ...(unit.oportunidade_demografica != null ? [`População estimada: ${numberText(unit.oportunidade_demografica)}`] : []),
      ...(unit.similaridade != null ? [`Parcela na referência: ${decimalText(unit.similaridade)}%`] : []),
    ],
  };
}

export function voteMarks(units: LocalTerritory["unidades"] | ElectoralUnit[], election: Election, local = false) {
  const max = units.reduce((largest, { votos }) => Math.max(largest, votos ?? 0), 0);
  const logarithmic = !local || (totalVotes(units) ?? 0) > 1000;
  const scaled = logarithmic ? Math.log1p : (votes: number) => votes;
  const result: Record<string, MapMark> = {};

  for (const unit of units) {
    if (election === "projecao-2030") {
      result[unit.id] = opportunityMark(unit);
      continue;
    }
    const intensity = scaled(Math.max(0, unit.votos ?? 0)) / (scaled(max) || 1);
    const className = unit.classe ?? "Sem comparação";
    const historical = election !== "2026";
    const color = historical ? historyColors[className] ?? chartColors.other
      : unit.votos == null || (local && unit.votos === 0) ? chartColors.other
        : sequentialColors[Math.min(sequentialColors.length - 1, Math.floor(intensity * sequentialColors.length))] ?? sequentialColors[0];
    const detail = historical
      ? [className, `Votos ${election}: ${numberText(unit.votos)}`, `Votos 2026: ${numberText(unit.votos_2026)}`,
        `Variação: ${decimalText(unit.diferenca_pp)}${unit.diferenca_pp == null ? "" : " p.p."}`]
      : [unit.votos == null ? "Votos indisponíveis" : `Total de votos: ${numberText(unit.votos)}`];
    if ("bairros" in unit) {
      detail.push(...unit.bairros.flatMap((item) => item.nome
        ? [`${item.nome}: ${item.votos == null ? "indisponível" : `${numberText(item.votos)} votos`}`] : []));
    }
    result[unit.id] = { color, name: unit.nome, detail };
  }
  return result;
}
