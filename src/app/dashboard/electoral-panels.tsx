import Link from "next/link";

import {
  dashboardData, type Concentration, type Dna, type ElectoralUnit, type Expansion,
  type GeoJSON, type LocalExpansion, type LocalTerritory, type Municipality, type Territory,
} from "@/lib/dashboard-api";

import { dashboardHref, numberText, percent, titleText, value, type Filter, type Search } from "./dashboard-state";
import { ConcentrationChart } from "./concentration-chart";
import { Bars, Filters, Metrics, Notice, Panel, Select, Table } from "./dashboard-ui";
import { TerritoryMap, VoteLegend } from "./territory-map";
import styles from "./dashboard.module.css";

export type PanelProps = { endpoint: string; filters: Filter; search: Search; city: string };

const elections = [
  { id: "2026", nome: "2026" }, { id: "2022", nome: "2022" }, { id: "2018", nome: "2018" },
];
const levels = [{ id: "municipio", nome: "Municípios" }, { id: "mesorregiao", nome: "Mesorregiões" }];
const noCity = { id: "", nome: "Selecione um município" };
const voteColors = ["#244157", "#215873", "#197b95", "#2eabb9", "#99e9d6"];
const expansionColors: Record<string, string> = { AZUL: "#55a9ef", VERDE: "#4ccba7", AMARELO: "#e1b96e", CINZA: "#516173" };

export async function municipalities() {
  return await dashboardData<Municipality[]>("geografia/municipios") ?? [];
}

function ranked(units: ElectoralUnit[]) {
  return units.filter((unit) => unit.votos != null).sort((a, b) => (b.votos ?? 0) - (a.votos ?? 0));
}

function voteMarks(units: ElectoralUnit[]) {
  const max = units.reduce((largest, { votos }) => Math.max(largest, votos ?? 0), 0);
  return Object.fromEntries(units.map(({ id, nome, votos }) => {
    const intensity = Math.sqrt(Math.max(0, votos ?? 0) / (max || 1));
    const color = votos == null ? "#1f3345" : voteColors[Math.min(4, Math.floor(intensity * 5))] ?? "#244157";
    return [id, { color, name: nome, detail: votos == null ? "Sem dados" : `${numberText(votos)} votos` }];
  }));
}

function expansionMarks(units: ElectoralUnit[]) {
  return Object.fromEntries(units.map((unit) => [unit.id, {
    color: expansionColors[unit.classe ?? "CINZA"] ?? "#516173",
    name: unit.nome,
    detail: `${unit.classe ? titleText(unit.classe) : "Sem classificação"} · ${numberText(unit.votos)} votos na base`,
  }]));
}

function ConcentrationPanel({ data }: { data: Concentration | null }) {
  const top = [1, 5, 15, 20].flatMap((rank) => {
    const row = data?.municipios.find((item) => item.rank === rank);
    return row ? [{ label: `Top ${rank}`, value: percent(row.fracao_acumulada * 100), note: `${numberText(row.votos_acumulados)} votos` }] : [];
  });

  return (
    <Panel title="Concentração territorial dos votos">
      {data && top.length ? <>
        <Metrics items={top} />
        <ConcentrationChart rows={data.municipios} />
        <details className={styles.details}>
          <summary>Ver os principais municípios</summary>
          <Table title="Concentração por posição" headings={["Município", "Votos", "Participação", "Acumulado"]}
            rows={data.municipios.slice(0, 20).map((row) => [row.municipio, numberText(row.votos), percent(row.fracao_votos * 100), percent(row.fracao_acumulada * 100)])} />
        </details>
      </> : <Notice>Concentração territorial indisponível para a candidatura.</Notice>}
    </Panel>
  );
}

export async function ElectoralPanel({ endpoint, filters, search, city }: PanelProps) {
  const level = value(search, "nivel") === "mesorregiao" ? "mesorregiao" : "municipio";
  const election = elections.find(({ id }) => id === value(search, "eleicao"))?.id ?? "2026";
  const state = { ...filters, nivel: level, eleicao: election };
  const query = new URLSearchParams({ nivel: level, eleicao: election });

  const [data, geo, towns, concentration] = await Promise.all([
    dashboardData<Territory>(`${endpoint}/territorio`, query),
    dashboardData<GeoJSON>(`geografia/malhas/${level === "municipio" ? "municipios" : "mesorregioes"}`),
    municipalities(), dashboardData<Concentration>(`${endpoint}/concentracao`),
  ]);
  const ranking = ranked(data?.unidades ?? []);
  const withVotes = ranking.filter(({ votos }) => (votos ?? 0) > 0);
  const first = withVotes[0];
  const sum = ranking.reduce((total, { votos }) => total + (votos ?? 0), 0);
  const activeCity = city || (level === "municipio" && first && /^\d{7}$/.test(first.id) ? first.id : "");

  return <>
    <Metrics items={[
      { label: `Votos em ${election}`, value: numberText(data?.disponivel && ranking.length ? sum : null) },
      { label: "Principal território", value: first?.nome ?? "—", ...(first ? { note: `${numberText(first.votos)} votos` } : {}) },
      { label: level === "municipio" ? "Municípios com votos" : "Mesorregiões com votos", value: numberText(data?.disponivel ? withVotes.length : null) },
      { label: "Participação do 1º território", value: percent(sum && first?.votos != null ? first.votos / sum * 100 : null) },
    ]} />
    <div className={styles.mapGrid}>
      <Panel title="Mapa de força eleitoral" action={
        <Filters base={{ ...filters, municipio: city }} label="Atualizar mapa">
          <Select name="eleicao" label="Eleição" options={elections} selected={election} />
          <Select name="nivel" label="Exibir por" options={levels} selected={level} />
        </Filters>
      }>
        {data?.disponivel && geo?.features.length ? <>
          <TerritoryMap key={`${level}-${election}-${endpoint}`} label={`Distribuição da votação por ${level === "municipio" ? "município" : "mesorregião"}`}
            geo={geo} marks={voteMarks(data.unidades)} selected={activeCity} {...(level === "municipio" ? { filter: state } : {})} />
          <VoteLegend />
        </> : <Notice>Mapa indisponível para este recorte.</Notice>}
      </Panel>
      <Panel title="Onde estão os votos">
        <Bars label="Territórios com mais votos" items={ranking.slice(0, 8).map((row) => ({
          key: row.id, value: row.votos, formatted: numberText(row.votos),
          label: level === "municipio"
            ? <Link href={`${dashboardHref({ ...state, municipio: row.id })}#municipio`} prefetch={false}>{row.nome ?? row.id}</Link>
            : row.nome ?? row.id,
        }))} />
      </Panel>
    </div>
    <Panel title="Votação dentro do município" id="municipio" action={towns.length > 0 && (
      <Filters base={state} label="Abrir município">
        <Select name="municipio" label="Município" options={[noCity, ...towns]} selected={activeCity} />
      </Filters>
    )}>
      {activeCity ? <LocalVotes endpoint={endpoint} city={activeCity} election={election} />
        : <Notice>Selecione um município para consultar a votação local.</Notice>}
    </Panel>
    <ConcentrationPanel data={concentration} />
  </>;
}

async function LocalVotes({ endpoint, city, election }: { endpoint: string; city: string; election: string }) {
  const local = await dashboardData<LocalTerritory>(`${endpoint}/territorio/${city}`, new URLSearchParams({ eleicao: election }));
  if (!local?.disponivel) return <Notice>Votação intramunicipal indisponível para este recorte.</Notice>;
  const rows = ranked(local.unidades);
  const districtVotes = new Map<string, { name: string; votes: number }>();
  for (const unit of local.unidades) {
    for (const district of unit.bairros) {
      if (district.votos == null) continue;
      const previous = districtVotes.get(district.id);
      districtVotes.set(district.id, { name: district.nome ?? district.id, votes: (previous?.votes ?? 0) + district.votos });
    }
  }
  const districts = [...districtVotes].sort(([, a], [, b]) => b.votes - a.votes);
  const bars = districts.length ? districts.map(([id, { name, votes }]) => ({ key: id, label: name, value: votes, formatted: numberText(votes) }))
    : rows.map((row) => ({ key: row.id, label: row.nome ?? row.id, value: row.votos, formatted: numberText(row.votos) }));

  return <div className={styles.mapGrid}>
    {local.geojson.features.length ? <TerritoryMap label={`Votação em ${local.municipio.nome}`} geo={local.geojson}
      marks={voteMarks(local.unidades)} outline={local.contorno} /> : <Notice>Malha municipal indisponível.</Notice>}
    <div className={styles.inset}>
      <h3>{local.municipio.nome}</h3>
      <Bars label={districts.length ? "Votação por bairro" : "Votação nas principais divisões municipais"} items={bars.slice(0, 8)} />
    </div>
  </div>;
}

export async function DnaPanel({ endpoint, filters, city }: PanelProps) {
  const [data, towns] = await Promise.all([
    dashboardData<Dna>(`${endpoint}/dna`, city ? new URLSearchParams({ municipio: city }) : undefined),
    municipalities(),
  ]);
  return <>
    <Panel title="Eleitor ideal da candidatura" action={towns.length > 0 && (
      <Filters base={filters} label="Filtrar perfil">
        <Select name="municipio" label="Território" options={[{ id: "", nome: "Minas Gerais" }, ...towns]} selected={city} />
      </Filters>
    )}>
      {data && (data.persona || data.eleitor_ideal.length) ? <>
        {data.persona && <h3 className={styles.persona}>{data.persona}</h3>}
        {data.resumo_perfil && <p className={styles.description}>{data.resumo_perfil}</p>}
        <Metrics items={data.eleitor_ideal.map(({ dimensao, categoria, percentual }) => ({ label: titleText(dimensao), value: categoria, note: percent(percentual) }))} />
      </> : <Notice>Perfil do eleitor indisponível para este recorte.</Notice>}
    </Panel>
    {data && <>
      <Panel title="Distribuição do eleitorado">
        {Object.values(data.distribuicao).some((rows) => rows.length) ? <div className={styles.gridTwo}>
          {Object.entries(data.distribuicao).filter(([, rows]) => rows.length).map(([dimension, rows]) => <div key={dimension} className={styles.inset}>
            <h3>{titleText(dimension)}</h3>
            <Bars label={titleText(dimension)} items={rows.map(({ categoria, percentual }) => ({ key: categoria, label: categoria, value: percentual, formatted: percent(percentual) }))} />
          </div>)}
        </div> : <Notice>Distribuição demográfica indisponível.</Notice>}
      </Panel>
      <Panel title="Perfis da base eleitoral">
        {data.clusters.length ? <div className={styles.gridTwo}>{data.clusters.map((cluster) => <article className={styles.inset} key={cluster.id}>
          <p className={styles.kicker}>{cluster.classificacao}</p>
          <h3>{cluster.persona}</h3>
          <p className={styles.description}>{cluster.motivo}</p>
          <p>{numberText(cluster.votos)} votos · {percent(cluster.percentual)}</p>
          <Table title={cluster.persona} headings={["Dimensão", "Categoria", "Participação"]} rows={cluster.demografia.map((item) => [titleText(item.dimensao), item.categoria, percent(item.percentual)])} />
        </article>)}</div> : <Notice>Perfis da base eleitoral indisponíveis.</Notice>}
      </Panel>
    </>}
  </>;
}

export async function ExpansionPanel({ endpoint, filters, search, city }: PanelProps) {
  const profile = value(search, "perfil").slice(0, 120) || "ELEITOR IDEAL";
  const query = new URLSearchParams({ perfil: profile });
  const state = { ...filters, perfil: profile };
  const [data, geo, local, towns] = await Promise.all([
    dashboardData<Expansion>(`${endpoint}/dna/expansao`, query), dashboardData<GeoJSON>("geografia/malhas/municipios"),
    city ? dashboardData<LocalExpansion>(`${endpoint}/dna/expansao/${city}`, query) : null, municipalities(),
  ]);

  return <>
    <Panel title="Potencial demográfico por município" action={data?.perfis_disponiveis.length ? (
      <Filters base={{ ...filters, municipio: city }} label="Atualizar perfil">
        <Select name="perfil" label="Perfil eleitoral" selected={profile} options={data.perfis_disponiveis.map((id) => ({ id, nome: titleText(id) }))} />
      </Filters>
    ) : null}>
      {data?.municipios.length && geo?.features.length ? <>
        <TerritoryMap label="Potencial demográfico dos municípios de Minas Gerais" geo={geo} marks={expansionMarks(data.municipios)} filter={state} selected={city} />
        <div className={styles.classLegend} aria-label="Classes no mapa">{Object.entries(expansionColors).map(([label, color]) => <span key={label}><i style={{ backgroundColor: color }} />{titleText(label)}</span>)}</div>
      </> : <Notice>Mapa de expansão indisponível para este recorte.</Notice>}
    </Panel>
    <Panel title="Potencial dentro do município" id="municipio" action={towns.length > 0 && (
      <Filters base={state} label="Abrir município">
        <Select name="municipio" label="Município" selected={city} options={[noCity, ...towns]} />
      </Filters>
    )}>
      {local?.disponivel && local.geojson.features.length ? <TerritoryMap label={`Potencial demográfico em ${local.municipio.nome}`} geo={local.geojson}
        marks={expansionMarks(local.setores)} outline={local.contorno} /> : <Notice>{city ? "Potencial intramunicipal indisponível para este recorte." : "Selecione um município para consultar as oportunidades locais."}</Notice>}
    </Panel>
  </>;
}
