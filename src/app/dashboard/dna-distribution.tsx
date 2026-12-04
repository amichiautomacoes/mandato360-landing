"use client";

import { useState } from "react";

import type { Dna } from "@/lib/dashboard-api";

import { categoryColors, chartColors } from "./chart-theme";
import { demographicDimensions as dimensions, numberText, percent } from "./dashboard-state";
import { Donut } from "./dashboard-graphics";
import { Notice } from "./dashboard-ui";
import styles from "./dashboard.module.css";

export function DnaDistribution({ data, reference }: { data: Dna; reference: Dna["distribuicao"] }) {
  const available = Object.keys(dimensions).filter((id) => data.distribuicao[id]?.some(({ percentual }) => (percentual ?? 0) > 0));
  const [dimension, setDimension] = useState(available[0] ?? "");
  const [category, setCategory] = useState("");
  const rows = data.distribuicao[dimension] ?? [];
  const total = rows.reduce((sum, { percentual }) => sum + (percentual ?? 0), 0);
  if (!available.length) return <Notice>Distribuição demográfica indisponível para este recorte.</Notice>;

  const namedCategories = [...new Set((reference[dimension] ?? rows).map(({ categoria }) => categoria))]
    .filter((name) => name.toLocaleLowerCase("pt-BR") !== "outros").slice(0, categoryColors.length);
  const visibleRows = new Map(rows.map((row) => [row.categoria, row.percentual ?? 0]));
  const remaining = rows.filter(({ categoria }) => !namedCategories.includes(categoria));
  const otherTotal = remaining.reduce((sum, row) => sum + (row.percentual ?? 0), 0);
  const selected = category && visibleRows.has(category) ? visibleRows.get(category) : undefined;
  const mutedUnlessSelected = (color: string, active: boolean) => category && !active
    ? `color-mix(in srgb, ${color} 55%, var(--m360-bg))`
    : color;
  const slices = namedCategories.flatMap((label, index) => {
    const value = visibleRows.get(label);
    const color = categoryColors[index];
    return value == null || !color ? [] : [{ label, value, color: mutedUnlessSelected(color, category === label) }];
  });
  if (otherTotal > 0) {
    slices.push({ label: "Outros", value: otherTotal, color: mutedUnlessSelected(chartColors.other, remaining.some(({ categoria }) => categoria === category)) });
  }

  return <div className={styles.profileDistribution}>
    <div className={styles.distributionControls} role="group" aria-label="Dimensão demográfica">
      {Object.entries(dimensions).map(([id, title]) => (
        <label className={styles.field} key={id}>
          <span>{title}</span>
          <select aria-label={title} disabled={!available.includes(id)} value={dimension === id ? category : ""} onChange={(event) => {
            setDimension(id);
            setCategory(event.currentTarget.value);
          }} onFocus={() => { if (available.includes(id) && dimension !== id) { setDimension(id); setCategory(""); } }}>
            <option value="">{available.includes(id) ? "Todas as categorias" : "Sem dados no recorte"}</option>
            {(data.distribuicao[id] ?? []).map(({ categoria }) => <option key={categoria}>{categoria}</option>)}
          </select>
        </label>
      ))}
    </div>
    <div className={styles.distributionChart}>
      <h4>{dimensions[dimension]}</h4>
      <Donut label={`Distribuição por ${dimensions[dimension]}`} center={numberText(data.votos_no_recorte)} caption="Votos no recorte"
        slices={slices} />
      {selected != null && total > 0 && <p className={styles.description}>{category} · {percent(selected / total * 100)} da distribuição</p>}
    </div>
  </div>;
}
