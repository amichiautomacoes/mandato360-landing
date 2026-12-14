"use client";

import { useId, useState, type ReactNode } from "react";

import { Icon } from "@/components/ui/Icon";
import { useClientReady } from "@/hooks/useMediaQuery";
import type { Municipality, Option } from "@/lib/dashboard-api";

import { deputyOffices, type DeputyOffice } from "./dashboard-state";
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

export function CandidatePicker({ module, office, candidates, selected }: {
  module: string; office: DeputyOffice; candidates: Option[]; selected: string;
}) {
  const id = useId();

  return (
    <div className={styles.candidatePicker}>
      <form action="/dashboard" aria-label="Filtrar por cargo">
        <input type="hidden" name="modulo" value={module} />
        <div className={styles.field}>
          <label htmlFor={`${id}-office`}>Cargo</label>
          <select id={`${id}-office`} name="cargo" defaultValue={office}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}>
            {deputyOffices.map(({ id: officeId, label }) => <option key={officeId} value={officeId}>{label}</option>)}
          </select>
        </div>
        <noscript><button className={styles.button} type="submit">Aplicar cargo</button></noscript>
      </form>
      <form action="/dashboard" aria-label="Candidatura">
        <input type="hidden" name="modulo" value={module} />
        <input type="hidden" name="cargo" value={office} />
        <div className={styles.field}>
          <label htmlFor={`${id}-candidate`}>Candidato</label>
          <select id={`${id}-candidate`} name="candidato" defaultValue={selected} disabled={!candidates.length}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}>
            {candidates.length ? candidates.map(({ id: candidateId, nome }) => <option key={candidateId} value={candidateId}>{nome}</option>)
              : <option value="">Nenhum candidato disponível</option>}
          </select>
        </div>
        {candidates.length > 0 && <noscript><button className={styles.button} type="submit">Ver candidatura</button></noscript>}
      </form>
    </div>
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
