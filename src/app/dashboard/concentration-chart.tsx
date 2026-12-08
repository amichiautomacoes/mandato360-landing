"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { Concentration } from "@/lib/dashboard-api";
import { chartColors } from "./chart-theme";
import { numberText, percent } from "./dashboard-state";
import styles from "./dashboard.module.css";

type Row = Concentration["municipios"][number];

function ConcentrationTooltip({ active, payload }: { active?: boolean | undefined; payload?: readonly { payload?: Row }[] | undefined }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className={styles.chartTooltip}>
    <strong>{row.rank}. {row.municipio}</strong>
    <span>Votos no município <b>{numberText(row.votos)}</b></span>
    <span>Votos acumulados <b>{numberText(row.votos_acumulados)}</b></span>
    <span>Participação acumulada <b>{percent(row.fracao_acumulada * 100)}</b></span>
  </div>;
}

export function ConcentrationChart({ rows }: { rows: Concentration["municipios"] }) {
  const gradient = useId().replaceAll(":", "");
  const largest = rows.at(-1)?.rank ?? 1;
  const ranks = [...new Set([1, 5, 15, 20, largest])].filter((rank) => rank <= largest);
  const description = useId();

  return <figure className={styles.concentrationFigure} aria-label="Participação acumulada dos votos por posição no ranking municipal" aria-describedby={description}>
    <div className={styles.curve}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={rows} margin={{ top: 20, right: 24, bottom: 8, left: 0 }} accessibilityLayer>
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartColors.data} stopOpacity={0.25} />
            <stop offset="100%" stopColor={chartColors.data} stopOpacity={0.015} />
          </linearGradient></defs>
          <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 5" />
          <XAxis type="number" dataKey="rank" scale="log" domain={[1, Math.max(2, largest)]} ticks={ranks}
            axisLine={false} tickLine={false} tickMargin={12} minTickGap={20}
            tick={{ fill: chartColors.axis, fontSize: 12 }} />
          <YAxis type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickFormatter={(value: number) => `${value * 100}%`} width={48} axisLine={false} tickLine={false}
            tick={{ fill: chartColors.axis, fontSize: 12 }} tickMargin={8} />
          <Tooltip content={<ConcentrationTooltip />} cursor={{ stroke: chartColors.axis, strokeDasharray: "3 4" }} isAnimationActive={false} />
          <Area type="linear" dataKey="fracao_acumulada" name="Participação acumulada" stroke={chartColors.data}
            strokeWidth={2} fill={`url(#${gradient})`} isAnimationActive={false} dot={false}
            activeDot={{ r: 5, fill: chartColors.data, stroke: "var(--m360-text)", strokeWidth: 2 }} />
          {ranks.map((rank) => {
            const row = rows.find((item) => item.rank === rank);
            return row ? <ReferenceDot key={rank} x={rank} y={row.fracao_acumulada} r={4}
              fill={chartColors.data} stroke="var(--m360-surface)" strokeWidth={2} /> : null;
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <figcaption id={description} className={styles.curveCaption}>Posição no ranking municipal <span>Escala logarítmica · votos acumulados</span></figcaption>
  </figure>;
}
