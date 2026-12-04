"use client";

import { useEffect, useRef } from "react";

import type { Concentration } from "@/lib/dashboard-api";

import { chartColors, resolveChartColor } from "./chart-theme";
import styles from "./dashboard.module.css";

export function ConcentrationChart({ rows }: { rows: Concentration["municipios"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !rows.length) return;

    const draw = () => {
      const { width, height } = element.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.scale(ratio, ratio);

      const left = 48, right = width - 18, top = 22, bottom = height - 39;
      const largest = rows.at(-1)?.rank ?? 1;
      const x = (rank: number) => left + (right - left) * Math.log(rank) / (Math.log(largest) || 1);
      const y = (amount: number) => bottom - (bottom - top) * Math.max(0, Math.min(1, amount));
      const theme = getComputedStyle(element);
      const seriesColor = resolveChartColor(theme, chartColors.data);
      const axisColor = resolveChartColor(theme, chartColors.axis);
      const gridColor = resolveChartColor(theme, chartColors.grid);
      context.font = `12px ${theme.fontFamily}`;
      context.fillStyle = axisColor;
      context.textAlign = "right";
      context.textBaseline = "middle";

      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        const line = y(fraction);
        context.beginPath();
        context.moveTo(left, line);
        context.lineTo(right, line);
        context.strokeStyle = gridColor;
        context.stroke();
        context.fillText(`${fraction * 100}%`, left - 8, line);
      }

      const line = new Path2D();
      for (const [index, { rank, fracao_acumulada }] of rows.entries()) {
        if (index === 0) line.moveTo(x(rank), y(fracao_acumulada));
        else line.lineTo(x(rank), y(fracao_acumulada));
      }

      const area = new Path2D(line);
      area.lineTo(x(largest), bottom);
      area.lineTo(left, bottom);
      area.closePath();
      context.fillStyle = resolveChartColor(theme, chartColors.area);
      context.fill(area);
      context.strokeStyle = seriesColor;
      context.lineWidth = Number.parseFloat(theme.getPropertyValue("--m360-viz-line"));
      context.stroke(line);

      context.textAlign = "center";
      const ticks = [...new Set([1, 5, 15, 20, largest])].filter((rank) => rank <= largest);
      let previous = -Infinity;
      for (const rank of ticks) {
        const row = rows.find((item) => item.rank === rank);
        if (!row) continue;
        const position = x(rank);
        context.beginPath();
        context.arc(position, y(row.fracao_acumulada), 4, 0, 2 * Math.PI);
        context.fillStyle = seriesColor;
        context.fill();
        if (position - previous < 28) continue;
        context.fillStyle = axisColor;
        context.fillText(String(rank), position, bottom + 15);
        previous = position;
      }
      context.fillStyle = axisColor;
      context.fillText("Posição no ranking municipal", (left + right) / 2, height - 10);
    };

    draw();
    let mounted = true;
    void document.fonts.ready.then(() => { if (mounted) draw(); });
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [rows]);

  return <canvas ref={canvas} className={styles.curve} role="img" aria-label="Participação acumulada dos votos por posição no ranking municipal" />;
}
