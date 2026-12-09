"use client";

import { useId } from "react";
import { Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip } from "recharts";

import { chartColors } from "./chart-theme";
import { percent } from "./dashboard-state";
import { Notice } from "./dashboard-ui";
import styles from "./dna.module.css";

export function DnaGauge({ label, value }: { label: string; value: number | null }) {
  const id = useId();
  if (value == null || !Number.isFinite(value) || value < 0) return <Notice>Indicador indisponível para este recorte.</Notice>;
  const max = Math.max(100, Math.ceil(value / 25) * 25);
  return <figure className={styles.gauge} aria-label={`${label}, ${percent(value)}, escala de 0 a ${percent(max)}`}>
    <div className={styles.gaugePlot} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <RadialBarChart data={[{ value, fill: chartColors.data }]} startAngle={180} endAngle={0} cy="88%" innerRadius="140%" outerRadius="166%">
          <PolarAngleAxis type="number" domain={[0, max]} tick={false} />
          <RadialBar id={id} dataKey="value" background={{ fill: chartColors.track }} cornerRadius={12} isAnimationActive={false} />
        </RadialBarChart>
      </ResponsiveContainer>
      <strong>{percent(value)}</strong>
    </div>
    <div className={styles.gaugeScale}><span>0%</span><span>{percent(max)}</span></div>
  </figure>;
}

type Slice = { label: string; value: number; color: string };

export function DnaDonut({ label, slices, center, selected, onSelect }: {
  label: string; slices: Slice[]; center: string; selected: string; onSelect: (category: string) => void;
}) {
  const id = useId();
  const valid = slices.filter(({ value }) => Number.isFinite(value) && value >= 0);
  const total = valid.reduce((sum, slice) => sum + slice.value, 0);
  if (!total) return <Notice>Composição indisponível para este recorte.</Notice>;
  const data = valid.filter(({ value }) => value > 0).map((slice) => ({ ...slice, fill: slice.color, opacity: selected && selected !== slice.label ? 0.3 : 1 }));
  const select = (name: string) => onSelect(selected === name ? "" : name);
  return <figure className={styles.donut} aria-label={label}>
    <div className={styles.donutPlot}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart accessibilityLayer>
          <Pie id={id} data={data} nameKey="label" dataKey="value" innerRadius="76%" outerRadius="94%" startAngle={90} endAngle={-270}
            paddingAngle={data.length > 1 ? 3 : 0} cornerRadius={5} stroke="none" isAnimationActive={false}
            onClick={(_, index) => { const slice = data[index]; if (slice) select(slice.label); }} style={{ cursor: "pointer" }} />
          <Tooltip cursor={false} content={({ active, payload }) => {
            const slice = payload?.[0]?.payload as Slice | undefined;
            return active && slice ? <div className={styles.tooltip}><strong>{slice.label}</strong><span>{percent(slice.value / total * 100)} da distribuição</span></div> : null;
          }} />
        </PieChart>
      </ResponsiveContainer>
      <div className={styles.donutCenter}><strong>{center}</strong><span>Votos no recorte</span></div>
    </div>
    <ul className={styles.legend} aria-label="Categorias da distribuição">
      {valid.map((slice) => <li key={slice.label}><button type="button" aria-pressed={selected === slice.label} onClick={() => select(slice.label)}>
        <i style={{ background: slice.color }} /><span>{slice.label}</span><strong>{percent(slice.value / total * 100)}</strong>
      </button></li>)}
    </ul>
  </figure>;
}
