"use client";

import { useId } from "react";
import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { chartColors } from "./chart-theme";
import { percent } from "./dashboard-state";
import { Notice } from "./dashboard-ui";
import styles from "./dre.module.css";

type Slice = { label: string; value: number; color: string; formatted?: string; percentage?: string };
type Series = { label: string; color: string };
type Row = { id: string; label: string; values: (number | null)[]; formatted: string[]; color?: string };

function ChartTooltip({ title, items }: { title: string; items: { label: string; formatted: string; color: string }[] }) {
  return <div className={styles.tooltip}>
    <strong>{title}</strong>
    {items.map((item) => <div key={item.label}><i style={{ background: item.color }} /><span>{item.label}</span><b>{item.formatted}</b></div>)}
  </div>;
}

export function DreDonut({ label, slices, center, caption }: { label: string; slices: Slice[]; center: string; caption?: string }) {
  const id = useId();
  const valid = slices.filter(({ value }) => Number.isFinite(value) && value >= 0);
  const total = valid.reduce((sum, slice) => sum + slice.value, 0);
  if (!total) return <Notice>Composição indisponível para este recorte.</Notice>;
  const data = valid.filter(({ value }) => value > 0).map((slice) => ({ ...slice, fill: slice.color }));

  return <figure className={styles.donutFigure} aria-label={label}>
    <div className={styles.donutPlot}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart accessibilityLayer>
          <Pie id={id} data={data} nameKey="label" dataKey="value" innerRadius="76%" outerRadius="95%"
            startAngle={90} endAngle={-270} paddingAngle={data.length > 1 ? 3 : 0} cornerRadius={5}
            stroke="none" isAnimationActive={false} />
          <Tooltip cursor={false} content={({ active, payload }) => {
            const slice = payload?.[0]?.payload as Slice | undefined;
            return active && slice ? <ChartTooltip title={slice.label} items={[
              { label: "Participação", formatted: slice.percentage ?? percent(slice.value / total * 100), color: slice.color },
              ...slice.formatted ? [{ label: "Valor", formatted: slice.formatted, color: slice.color }] : [],
            ]} /> : null;
          }} />
        </PieChart>
      </ResponsiveContainer>
      <div className={styles.donutCenter}><strong className={center.length > 12 ? styles.longValue : undefined}>{center}</strong><span>{caption}</span></div>
    </div>
    <ul className={styles.donutLegend} aria-label={`${label}: valores`}>
      {valid.map((slice) => <li key={slice.label}>
        <i style={{ background: slice.color }} /><span>{slice.label}</span>
        <div>{slice.formatted && <strong>{slice.formatted}</strong>}<span>{slice.percentage ?? percent(slice.value / total * 100)}</span></div>
      </li>)}
    </ul>
  </figure>;
}

export function DreGauge({ label, value }: { label: string; value: number | null }) {
  const id = useId();
  if (value == null || !Number.isFinite(value) || value < 0) return <Notice>Indicador indisponível para este recorte.</Notice>;
  // Preserve the original expanding scale: an overcommitted budget must never be capped at 100%.
  const max = Math.max(100, Math.ceil(value / 25) * 25);
  const progress = value / max;
  return <figure className={styles.gaugeFigure} aria-label={`${label}, ${percent(value)}, escala de 0 a ${percent(max)}`}>
    <div className={styles.gaugePlot} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart accessibilityLayer={false}>
          <Pie id={id} data={[{ value: progress, fill: chartColors.data }, { value: 1 - progress, fill: chartColors.track }]}
            dataKey="value" startAngle={180} endAngle={0} cy="90%" innerRadius={110} outerRadius={132}
            stroke="none" cornerRadius={6} isAnimationActive={false} />
        </PieChart>
      </ResponsiveContainer>
      <div className={styles.gaugeValue}><strong>{percent(value)}</strong><span>da receita comprometida</span></div>
    </div>
    <div className={styles.gaugeScale}><span>0%</span><span>{percent(max)}</span></div>
  </figure>;
}

export function DreComparisons({ label, rows, series, ranked = false }: { label: string; rows: Row[]; series: Series[]; ranked?: boolean }) {
  const id = useId();
  if (!rows.length) return <Notice>Comparação indisponível para este recorte.</Notice>;
  const max = Math.max(1, ...rows.flatMap((row) => row.values.filter((value): value is number => value != null && Number.isFinite(value))));
  return <figure className={styles.barFigure} aria-label={label}>
    {series.length > 1 && <div className={styles.seriesLegend}>{series.map((item) => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}</div>}
    <ol className={styles.barRows}>
      {rows.map((row, index) => <li key={row.id}>
        <div className={styles.barHeading}>{ranked && <span className={styles.rank}>{index + 1}</span>}<span>{row.label}</span></div>
        <div className={styles.barValues}>{series.map((item, s) => <span key={item.label}>
          {series.length > 1 && <i style={{ background: item.color }} />}
          <span className={styles.srOnly}>{item.label}: </span><strong>{row.formatted[s] ?? "—"}</strong>
        </span>)}</div>
        <div className={styles.barPlot} style={{ height: series.length > 1 ? 46 : 22 }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={[Object.fromEntries(row.values.map((value, s) => [`series${s}`, value != null && Number.isFinite(value) ? value : null]))]}
              layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barGap={6} accessibilityLayer>
              <CartesianGrid horizontal={false} vertical stroke={chartColors.grid} strokeDasharray="3 5" />
              <XAxis type="number" domain={[0, max]} hide ticks={[0, max / 4, max / 2, max * 3 / 4, max]} />
              <YAxis type="category" hide />
              <Tooltip cursor={{ fill: "var(--m360-data-soft)" }} content={({ active }) => active ? <ChartTooltip title={row.label}
                items={series.map((item, s) => ({ ...item, formatted: row.formatted[s] ?? "—" }))} /> : null} />
              {series.map((item, s) => <Bar key={item.label} id={`${id}-${index}-${s}`} name={item.label} dataKey={`series${s}`}
                fill={row.color ?? item.color} radius={[0, 4, 4, 0]} barSize={14}
                background={{ fill: chartColors.track, radius: 4 }} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </li>)}
    </ol>
  </figure>;
}

export function DreStages({ label, items }: { label: string; items: Slice[] }) {
  if (!items.length || items.some(({ value }) => !Number.isFinite(value) || value < 0) || !items.some(({ value }) => value > 0)) {
    return <Notice>Etapas financeiras indisponíveis.</Notice>;
  }
  return <DreComparisons label={label} series={[{ label: "Total da etapa", color: chartColors.data }]}
    rows={items.map((item) => ({ id: item.label, label: item.label, color: item.color, values: [item.value], formatted: [item.formatted ?? String(item.value)] }))} />;
}
