import type { ReactNode } from "react";

import { chartColors } from "./chart-theme";
import { percent } from "./dashboard-state";
import { Notice } from "./dashboard-ui";
import styles from "./dashboard.module.css";

type Slice = { label: string; value: number; color: string; formatted?: string };

export function Donut({ label, slices, center, caption, showLegend = true }: {
  label: string; slices: Slice[]; center: ReactNode; caption?: string; showLegend?: boolean;
}) {
  const valid = slices.filter(({ value }) => Number.isFinite(value) && value >= 0);
  const total = valid.reduce((sum, { value }) => sum + value, 0);
  if (!total) return <Notice>Composição indisponível para este recorte.</Notice>;

  const visible = valid.filter(({ value }) => value > 0);
  let angle = 0;
  const segments = [];
  for (const { color, value } of visible) {
    const start = angle;
    const width = value / total * 360;
    angle += width;
    const gap = `min(${width / 4}deg, var(--donut-half-gap))`;
    segments.push(visible.length === 1 ? `${color} 0deg 360deg` : [
      `var(--dashboard-inset) ${start}deg calc(${start}deg + ${gap})`,
      `${color} calc(${start}deg + ${gap}) calc(${angle}deg - ${gap})`,
      `var(--dashboard-inset) calc(${angle}deg - ${gap}) ${angle}deg`,
    ].join(", "));
  }

  const visual = <span className={styles.donut} style={{ backgroundImage: visible.length === 1 ? undefined : `conic-gradient(${segments.join(", ")})`, backgroundColor: visible[0]?.color }} aria-hidden="true">
    <span className={styles.donutCenter}><strong>{center}</strong>{caption && <small>{caption}</small>}</span>
  </span>;
  if (!showLegend) return <span role="img" aria-label={label}>{visual}</span>;
  return <figure className={styles.donutFigure} aria-label={label}>
    {visual}
    <ul className={styles.donutLegend}>{valid.map((slice) => <li key={slice.label}>
      <i style={{ backgroundColor: slice.color }} /><span>{slice.label}</span><strong>{slice.formatted ?? percent(slice.value / total * 100)}</strong>
    </li>)}</ul>
  </figure>;
}

export function Gauge({ label, value }: { label: string; value: number | null }) {
  if (value == null || !Number.isFinite(value) || value < 0) return <Notice>Indicador indisponível para este recorte.</Notice>;
  const max = Math.max(100, Math.ceil(value / 25) * 25);
  const arc = value / max * 180;

  return <figure className={styles.gaugeFigure} aria-label={`${label}, ${percent(value)}`}>
    <div className={styles.gauge} aria-hidden="true">
      <div className={styles.gaugeArc} style={{ backgroundImage: `conic-gradient(from 270deg, ${chartColors.data} ${arc}deg, ${chartColors.track} ${arc}deg 180deg, transparent 180deg)` }} />
      <strong>{percent(value)}</strong>
    </div>
    <div className={styles.gaugeScale}><span>0%</span><span>{percent(max)}</span></div>
  </figure>;
}

export function Stages({ label, items }: { label: string; items: Slice[] }) {
  const max = Math.max(0, ...items.map(({ value }) => value));
  if (!max || items.some(({ value }) => !Number.isFinite(value) || value < 0)) return <Notice>Etapas financeiras indisponíveis.</Notice>;

  return <ol className={styles.stages} aria-label={label}>{items.map(({ label: name, value, formatted, color }) => <li key={name}>
    <div><span>{name}</span><strong>{formatted}</strong></div>
    <div className={styles.stageBar} aria-hidden="true"><i style={{ width: `${value / max * 100}%`, backgroundColor: color }} /></div>
  </li>)}</ol>;
}

export function Comparisons({ label, rows, series }: {
  label: string;
  rows: { id: string; label: string; values: (number | null)[]; formatted: string[] }[];
  series: { label: string; color: string }[];
}) {
  if (!rows.length) return <Notice>Comparação indisponível para este recorte.</Notice>;
  const max = Math.max(1, ...rows.flatMap(({ values }) => values.map((value) => value ?? 0)));

  return <figure aria-label={label} className={styles.comparison}>
    <div className={styles.classLegend}>{series.map(({ label: name, color }) => <span key={name}><i style={{ backgroundColor: color }} />{name}</span>)}</div>
    <ul className={styles.comparisonRows}>{rows.map((row) => <li key={row.id}>
      <strong>{row.label}</strong>
      {series.map(({ label: name, color }, index) => <div key={name} className={styles.comparisonBar} aria-label={`${name}: ${row.formatted[index]}`}>
        <div aria-hidden="true"><i style={{ width: `${(row.values[index] ?? 0) / max * 100}%`, backgroundColor: color }} /></div>
        <span>{row.formatted[index]}</span>
      </div>)}
    </li>)}</ul>
  </figure>;
}
