"use client";

import { useId, useState, type ReactNode } from "react";

import { Icon } from "@/components/ui/Icon";
import { useClientReady } from "@/hooks/useMediaQuery";
import type { Municipality, Option } from "@/lib/dashboard-api";

import styles from "./dashboard.module.css";

export function DashboardControls({ children }: { children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ready = useClientReady();

  return <>
    <button type="button" className={styles.menuButton} hidden={!ready} aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon name={open ? "close" : "menu"} size={20} /> Módulos do dashboard
    </button>
    <div id={id} className={styles.sideControls} data-open={!ready || open}>{children}</div>
  </>;
}

export function CandidatePicker({ module, candidates, selected }: { module: string; candidates: Option[]; selected: string }) {
  const id = useId();

  return (
    <form action="/dashboard" className={styles.candidatePicker} aria-label="Candidatura">
      <input type="hidden" name="modulo" value={module} />
      <div className={styles.field}>
        <label htmlFor={id}>Candidato</label>
        <select id={id} name="candidato" defaultValue={selected} disabled={!candidates.length}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}>
          {candidates.length ? candidates.map(({ id: candidateId, nome }) => <option key={candidateId} value={candidateId}>{nome}</option>)
            : <option value="">Nenhum candidato disponível</option>}
        </select>
      </div>
      {candidates.length > 0 && <noscript><button className={styles.button} type="submit">Ver candidatura</button></noscript>}
    </form>
  );
}

export function MunicipalityFields({ towns, selectedCity, selectedRegion, regionName = "mesorregiao", cityName = "municipio", emptyLabel = "Selecione um município" }: {
  towns: Municipality[]; selectedCity: string; selectedRegion: string; regionName?: string; cityName?: string; emptyLabel?: string;
}) {
  const id = useId();
  const [region, setRegion] = useState(selectedRegion);
  const [city, setCity] = useState(selectedCity);
  const regions = [...new Set(towns.flatMap(({ mesorregiao }) => mesorregiao ? [mesorregiao] : []))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const options = region ? towns.filter(({ mesorregiao }) => mesorregiao === region) : towns;

  return <>
    <div className={styles.field}>
      <label htmlFor={`${id}-region`}>Mesorregião</label>
      <select id={`${id}-region`} name={regionName} value={region} onChange={(event) => {
        const nextRegion = event.currentTarget.value;
        setRegion(nextRegion);
        if (nextRegion && !towns.some((town) => town.id === city && town.mesorregiao === nextRegion)) setCity("");
      }}>
        <option value="">Todas</option>
        {regions.map((name) => <option key={name}>{name}</option>)}
      </select>
    </div>
    <div className={styles.field}>
      <label htmlFor={`${id}-city`}>Município</label>
      <select id={`${id}-city`} name={cityName} value={city} onChange={(event) => setCity(event.currentTarget.value)}>
        <option value="">{emptyLabel}</option>
        {options.map(({ id: code, nome }) => <option key={code} value={code}>{nome}</option>)}
      </select>
    </div>
  </>;
}
