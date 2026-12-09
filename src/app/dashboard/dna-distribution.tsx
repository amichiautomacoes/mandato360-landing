"use client";

import { useState } from "react";

import type { Dna } from "@/lib/dashboard-api";

import { categoryColors, chartColors } from "./chart-theme";
import { demographicDimensions as dimensions, numberText, percent } from "./dashboard-state";
import { DnaDonut } from "./dna-charts";
import { Notice } from "./dashboard-ui";
import styles from "./dashboard.module.css";
import dna from "./dna.module.css";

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
  const slices: { label: string; value: number; color: string }[] = namedCategories.flatMap((label, index) => {
    const value = visibleRows.get(label);
    const color = categoryColors[index];
    return value == null || !color ? [] : [{ label, value, color }];
  });
  if (otherTotal > 0) {
    slices.push({ label: "Outros", value: otherTotal, color: chartColors.other });
  }

  const selectedSlice = category && !namedCategories.includes(category) ? "Outros" : category;
  return <div className={dna.distribution}>
    <div className={dna.dimensions} role="group" aria-label="Dimensão demográfica">
      {Object.entries(dimensions).map(([id, title]) => (
        <button type="button" key={id} disabled={!available.includes(id)} aria-pressed={dimension === id}
          onClick={() => { setDimension(id); setCategory(""); }}>{title}</button>
      ))}
    </div>
    <div className={dna.distributionBody}>
      <div className={dna.distributionFilter}>
        <h4>{dimensions[dimension]}</h4>
        <label className={styles.field}><span>Categoria</span><select aria-label={`Categoria de ${dimensions[dimension]}`} value={category}
          onChange={(event) => setCategory(event.currentTarget.value)}>
          <option value="">Todas as categorias</option>
          {rows.map(({ categoria }) => <option key={categoria}>{categoria}</option>)}
          {otherTotal > 0 && !rows.some(({ categoria }) => categoria === "Outros") && <option>Outros</option>}
        </select></label>
        {category && total > 0 && <p className={styles.description}>{category} · {percent((category === "Outros" ? otherTotal : selected ?? 0) / total * 100)} da distribuição</p>}
      </div>
      <DnaDonut label={`Distribuição por ${dimensions[dimension]}`} center={numberText(data.votos_no_recorte)}
        slices={slices} selected={selectedSlice} onSelect={setCategory} />
    </div>
  </div>;
}
