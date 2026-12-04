export const chartColors = {
  data: "var(--m360-data)",
  area: "var(--m360-data-soft)",
  highlight: "var(--m360-viz-highlight)",
  context: "var(--m360-viz-context)",
  other: "var(--m360-viz-other)",
  above: "var(--m360-viz-div-pos)",
  midpoint: "var(--m360-viz-div-mid)",
  below: "var(--m360-viz-div-neg)",
  positive: "var(--m360-success)",
  warning: "var(--m360-warning)",
  negative: "var(--m360-danger)",
  track: "var(--m360-track)",
  grid: "var(--m360-viz-grid)",
  axis: "var(--m360-viz-axis)",
  border: "var(--m360-bg)",
  outline: "var(--m360-text)",
};

export const categoryColors = ["var(--m360-viz-cat-1)", "var(--m360-viz-cat-2)", "var(--m360-viz-cat-3)", "var(--m360-viz-cat-4)"] as const;
export const sequentialColors = ["var(--m360-viz-seq-1)", "var(--m360-viz-seq-2)", "var(--m360-viz-seq-3)", "var(--m360-viz-seq-4)"] as const;

// Canvas recebe a cor resolvida. CSS aceita a referência ao token diretamente.
export function resolveChartColor(style: CSSStyleDeclaration, color: string) {
  return color.startsWith("var(") ? style.getPropertyValue(color.slice(4, -1)).trim() : color;
}
