import { useId, type ReactNode } from "react";

import type { Option } from "@/lib/dashboard-api";

import type { Filter } from "./dashboard-state";
import styles from "./dashboard.module.css";

export function Panel({ title, action, children, id, subordinate = false }: {
  title: string; action?: ReactNode; children: ReactNode; id?: string; subordinate?: boolean;
}) {
  return (
    <section className={styles.panel} id={id}>
      <div className={styles.panelHeading}>
        {subordinate ? <h3>{title}</h3> : <h2>{title}</h2>}
        {action}
      </div>
      {children}
    </section>
  );
}

export function SectionHeading({ title, subtitle, id, compact = false }: {
  title: string; subtitle: string; id?: string; compact?: boolean;
}) {
  return (
    <header id={id} className={compact ? styles.subheading : styles.sectionHeading}>
      {compact ? <h3>{title}</h3> : <h2>{title}</h2>}
      <p>{subtitle}</p>
    </header>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className={styles.notice} role="status">{children}</p>;
}

export function Metrics({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className={styles.metrics}>
      {items.map(({ label, value, note }) => (
        <div key={label} className={styles.metric}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          {note && <dd className={styles.metricNote}>{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Select({ name, label, options, selected }: {
  name: string; label: string; options: readonly Option[]; selected: string;
}) {
  const id = useId();

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={selected}>
        {options.map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
      </select>
    </div>
  );
}

export function Filters({ base, children, label = "Aplicar filtros", anchor }: { base: Filter; children: ReactNode; label?: string; anchor?: string }) {
  return (
    <form action={anchor ? `/dashboard#${anchor}` : "/dashboard"} className={styles.filters} aria-label={label}>
      {Object.entries(base).filter(([, item]) => item).map(([key, item]) => <input type="hidden" key={key} name={key} value={item} />)}
      {children}
      <button className={styles.button} type="submit">{label}</button>
    </form>
  );
}

export function Table({ title, headings, rows }: { title: string; headings: string[]; rows: readonly ReactNode[][] }) {
  if (rows.length === 0) return <Notice>Sem registros neste recorte.</Notice>;

  return (
    <div className={styles.tableFrame} role="region" aria-label={title} tabIndex={0}>
      <table className={styles.table} aria-label={title}>
        <thead><tr>{headings.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, column) => column === 0
              ? <th scope="row" key={column}>{cell}</th>
              : <td key={column}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Bars({ items, label }: { items: { key: string; label: ReactNode; value: number | null; formatted: string }[]; label: string }) {
  if (!items.length) return <Notice>Sem registros neste recorte.</Notice>;
  const max = items.reduce((largest, { value }) => Math.max(largest, value ?? 0), 0);

  return (
    <ul className={styles.bars} aria-label={label}>
      {items.map((item) => (
        <li key={item.key}>
          <span className={styles.barLabel}>{item.label}</span>
          <strong>{item.formatted}</strong>
          <progress aria-hidden="true" max={max || 1} value={item.value ?? 0} />
        </li>
      ))}
    </ul>
  );
}
