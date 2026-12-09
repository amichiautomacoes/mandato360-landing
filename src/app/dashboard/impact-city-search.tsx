"use client";

import { useId, useRef, useState } from "react";
import type { Option } from "@/lib/dashboard-api";
import styles from "./impact.module.css";

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export function ImpactCitySearch({ name, label, options, selected }: {
  name: string; label: string; options: readonly Option[]; selected: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(options.find(({ id }) => id === selected)?.nome ?? "");
  const [chosen, setChosen] = useState(selected);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = options.filter(({ nome }) => normalize(nome).includes(normalize(query))).slice(0, 50);

  function choose(option: Option) {
    setQuery(option.nome);
    setChosen(option.id);
    setOpen(false);
    setActive(-1);
  }

  return <div className={styles.search} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <label htmlFor={id}>{label}</label>
    <input type="hidden" name={name} value={chosen} />
    <div className={styles.searchInput}>
      <input ref={input} id={id} role="combobox" type="text" autoComplete="off" placeholder="Buscar município…"
        value={query} aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-option-${active}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(event) => { event.currentTarget.setCustomValidity(event.target.value ? "Selecione um município na lista de resultados." : ""); setQuery(event.target.value); setChosen(""); setOpen(true); setActive(-1); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); setOpen(true);
            const next = event.key === "ArrowDown" ? Math.min(active + 1, matches.length - 1) : Math.max(active - 1, 0);
            setActive(next);
            document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: "nearest" });
          } else if (event.key === "Enter" && open) {
            event.preventDefault();
            const option = matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
            if (option) { choose(option); event.currentTarget.setCustomValidity(""); }
          } else if (event.key === "Escape") { event.preventDefault(); setOpen(false); setActive(-1); }
        }} />
      {query && <button type="button" aria-label={`Limpar ${label.toLocaleLowerCase("pt-BR")}`} onClick={() => {
        setQuery(""); setChosen(""); setActive(-1); input.current?.setCustomValidity(""); input.current?.focus();
      }}>Limpar</button>}
    </div>
    {open && <div className={styles.results}>
      <ul id={`${id}-list`} role="listbox" aria-label={label}>
        {matches.map((option, index) => <li key={option.id} id={`${id}-option-${index}`} role="option"
          aria-selected={option.id === chosen} data-pointed={active === index || undefined}
          onPointerDown={(event) => event.preventDefault()} onClick={() => {
            choose(option); input.current?.setCustomValidity("");
          }}>{option.nome}</li>)}
      </ul>
      {!matches.length && <p role="status">Nenhum município encontrado.</p>}
      {matches.length === 50 && <p>Digite mais letras para refinar a busca.</p>}
    </div>}
  </div>;
}
