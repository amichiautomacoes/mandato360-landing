"use client";

import { Bar, BarChart, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { chartColors } from "./chart-theme";
import { numberText, percent } from "./dashboard-state";
import { Notice } from "./dashboard-ui";
import styles from "./dashboard.module.css";

export function ConcentrationRing({ share, rank }: { share: number; rank: number }) {
  return <span className={styles.concentrationRing} role="img" aria-label={`Top ${rank} concentra ${percent(share * 100)} dos votos`}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <PieChart accessibilityLayer={false}>
        <Pie data={[{ value: share, fill: chartColors.data }, { value: 1 - share, fill: chartColors.track }]}
          dataKey="value" innerRadius="80%" outerRadius="94%" startAngle={90} endAngle={-270}
          stroke="none" cornerRadius={5} paddingAngle={share > 0 && share < 1 ? 2 : 0} isAnimationActive={false} />
      </PieChart>
    </ResponsiveContainer>
    <span className={styles.ringValue}><strong>{percent(share * 100)}</strong><small>dos votos</small></span>
  </span>;
}

type BarItem = { key: string; label: string; value: number | null; formatted: string };

export function TerritoryBars({ items, label }: { items: BarItem[]; label: string }) {
  if (!items.length) return <Notice>Sem registros neste recorte.</Notice>;
  const max = Math.max(0, ...items.map(({ value }) => value ?? 0));
  return <ol className={styles.territoryBars} aria-label={label}>
    {items.map((item, index) => <li key={item.key}>
      <span className={styles.barRank}>{numberText(index + 1)}</span>
      <div className={styles.territoryBarContent}>
        <div><span>{item.label}</span><strong>{item.formatted}</strong></div>
        {item.value == null ? <span className={styles.description}>Votos indisponíveis</span> :
          <div className={styles.territoryBarTrack} aria-hidden="true">
            <ResponsiveContainer width="100%" height={10} minWidth={0}>
              <BarChart layout="vertical" data={[{ value: item.value }]} margin={{ top: 0, bottom: 0, left: 0, right: 0 }} accessibilityLayer={false}>
                <XAxis type="number" domain={[0, max || 1]} hide />
                <YAxis type="category" hide />
                <Bar dataKey="value" fill={chartColors.data} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
      </div>
    </li>)}
  </ol>;
}
