import Link from "next/link";

import {
  dashboardData, type Concentration, type ElectoralUnit, type GeoJSON, type LocalTerritory, type Municipality, type Territory,
} from "@/lib/dashboard-api";

import { ConcentrationChart } from "./concentration-chart";
import { chartColors } from "./chart-theme";
import { MunicipalityFields } from "./dashboard-controls";
import { Donut } from "./dashboard-graphics";
import { cityCode, dashboardHref, numberText, omit, percent, value, type Filter, type Search } from "./dashboard-state";
import { Bars, Filters, Metrics, Notice, Panel, SectionHeading, Select, Table } from "./dashboard-ui";
import { DetailDialog } from "./detail-dialog";
import { electionValue, elections, historyColors, knownVotes, municipalVotes, municipalities, opportunityClasses,
  regionId, statewideVotes, totalVotes, voteMarks, type Election, type Level } from "./territory-data";
import { TerritoryMap, VoteLegend } from "./territory-map";
import styles from "./dashboard.module.css";

export type PanelProps = { endpoint: string; filters: Filter; search: Search; city: string };

const levels = [{ id: "mesorregiao", nome: "Mesorregião" }, { id: "municipio", nome: "Município" }];
const concentrationRanks = [1, 5, 15, 20];

export function ElectionSelector({ election, filters, field, anchor, context }: {
  election: Election; filters: Filter; field: string; anchor: string; context: string;
}) {
  return <div className={styles.segmentGroup}>
    <span>Eleição exibida no mapa</span>
    <nav aria-label={`Eleição exibida no mapa ${context}`} className={styles.segments}>
      {elections.map(({ id, nome }) => <Link key={id} href={`${dashboardHref({ ...filters, [field]: id })}#${anchor}`}
        prefetch={false} aria-current={election === id ? "true" : undefined}>{nome}</Link>)}
    </nav>
  </div>;
}

function ElectionLegend({ election }: { election: Election }) {
  if (election === "2026") return <VoteLegend />;
  const items = election === "projecao-2030"
    ? Object.values(opportunityClasses)
    : Object.entries(historyColors).map(([label, color]) => ({ label, color }));
  return <div className={styles.classLegend} aria-label="Legenda do mapa">{items.map(({ label, color }) => <span key={label}><i style={{ backgroundColor: color }} />{label}</span>)}</div>;
}

function localRanking(territory: LocalTerritory | null) {
  if (territory?.ranking_bairros?.length) return territory.ranking_bairros.flatMap(({ id, nome, votos }) => nome && votos != null ? [{ id, nome, votos }] : []);
  const neighborhoods = new Map<string, { id: string; nome: string; votos: number }>();
  for (const unit of territory?.unidades ?? []) {
    for (const row of unit.bairros) {
      if (row.votos == null || !row.nome) continue;
      const key = row.id || row.nome;
      const previous = neighborhoods.get(key);
      neighborhoods.set(key, { id: key, nome: row.nome, votos: (previous?.votos ?? 0) + row.votos });
    }
  }
  return [...neighborhoods.values()].sort((a, b) => b.votos - a.votos);
}

function regionalLeader(towns: Municipality[], units: ElectoralUnit[]) {
  const byCity = new Map(towns.map(({ id, mesorregiao }) => [id, mesorregiao]));
  const totals = new Map<string, number>();
  for (const unit of units) {
    const region = byCity.get(unit.id);
    if (region && unit.votos != null && unit.votos > 0) totals.set(region, (totals.get(region) ?? 0) + unit.votos);
  }
  return [...totals].sort((a, b) => b[1] - a[1])[0];
}

function voteShare(votes: number | null | undefined, total: number | null) {
  return percent(votes != null && total != null && total > 0 ? votes / total * 100 : null);
}

function ConcentrationPanel({ data }: { data: Concentration | null }) {
  const rows = data?.municipios ?? [];
  const first = rows[0];
  const top15 = rows[Math.min(rows.length, 15) - 1];

  return <>
    <SectionHeading title="Concentração territorial dos votos" subtitle="Quanto da votação total está concentrada nos municípios onde o candidato mais recebeu votos." />
    <Panel title="Votos acumulados por município" subordinate>
      {first && top15 ? <>
        <div className={styles.metricGrid}>
          {concentrationRanks.map((rank) => {
            const last = rows[Math.min(rows.length, rank) - 1];
            if (!last) return null;
            const share = Math.max(0, Math.min(last.fracao_acumulada, 1));
            const batch = concentrationRanks.filter((mark) => mark <= rank && mark <= last.rank);
            if (last.rank < rank && !batch.includes(last.rank)) batch.push(last.rank);
            const breakdown = batch.flatMap((end, i) => {
              const row = rows[end - 1];
              if (!row) return [];
              const start = batch[i - 1] ?? 0;
              const previous = rows[start - 1];
              return [[start + 1 === end ? row.municipio : `Posições ${start + 1} a ${end}`,
                numberText(row.votos_acumulados - (previous?.votos_acumulados ?? 0)),
                percent((row.fracao_acumulada - (previous?.fracao_acumulada ?? 0)) * 100)]];
            });
            return <DetailDialog title={`Composição dos votos — Top ${rank}`} key={rank} trigger={<>
              <span className={styles.badge}>Top {rank}</span>
              <Donut label={`Top ${rank} concentra ${percent(share * 100)} dos votos`} center={percent(share * 100)} showLegend={false}
                slices={[{ label: "Participação", color: chartColors.data, value: share }, { label: "Restante", color: chartColors.track, value: 1 - share }]} />
              <strong>{numberText(last.votos_acumulados)} votos</strong>
            </>}>
              <Table title="Composição acumulada" headings={["Grupo", "Votos", "Participação"]} rows={breakdown} />
              <p className={styles.description}>Total acumulado de {numberText(last.votos_acumulados)} votos em {numberText(last.rank)} municípios ({percent(share * 100)}).</p>
            </DetailDialog>;
          })}
        </div>
        <p className={styles.description}><strong>{first.municipio}</strong> lidera com {percent(first.fracao_acumulada * 100)} dos votos. Os {top15.rank} primeiros municípios concentram {percent(top15.fracao_acumulada * 100)}.</p>
        {[5, 15, 20].map((rank) => <details key={rank} className={styles.details}>
          <summary>Ver municípios do Top {rank}</summary>
          <Table title={`Municípios do Top ${rank}`} headings={["Município", "Votos", "Participação", "Acumulado"]}
            rows={rows.slice(0, rank).map((row) => [`${row.rank}. ${row.municipio}`, numberText(row.votos), percent(row.fracao_votos * 100), percent(row.fracao_acumulada * 100)])} />
        </details>)}
        <ConcentrationChart rows={rows} />
      </> : <Notice>Concentração territorial indisponível para a candidatura.</Notice>}
    </Panel>
  </>;
}

export async function ElectoralPanel({ endpoint, filters, search, city }: PanelProps) {
  const level: Level = value(search, "nivel") === "municipio" ? "municipio" : "mesorregiao";
  const election = electionValue(value(search, "eleicao"));
  const localElection = electionValue(value(search, "eleicao_bairro"));
  const metricYear = election === "projecao-2030" ? "2026" : election;
  const localYear = localElection === "projecao-2030" ? "2026" : localElection;
  const state = { ...filters, nivel: level, eleicao: election, eleicao_bairro: localElection, municipio: city, mesorregiao: value(search, "mesorregiao") };
  const displayed = statewideVotes(endpoint, level, election);

  const [data, municipal, geo, towns, concentration] = await Promise.all([
    displayed,
    level === "municipio" && metricYear === election ? displayed : statewideVotes(endpoint, "municipio", metricYear),
    dashboardData<GeoJSON>(`geografia/malhas/${level === "municipio" ? "municipios" : "mesorregioes"}`),
    municipalities(), dashboardData<Concentration>(`${endpoint}/concentracao`),
  ]);
  const ranking = knownVotes(municipal?.unidades ?? []);
  const positive = ranking.filter(({ votos }) => (votos ?? 0) > 0);
  const leader = positive[0];
  const total = totalVotes(ranking);
  const leadingRegion = regionalLeader(towns, ranking);
  const hasData = total != null;
  const region = state.mesorregiao && towns.some((town) => town.mesorregiao === state.mesorregiao) ? state.mesorregiao : "";
  const activeCity = city && (!towns.length || towns.some((town) => town.id === city && (!region || town.mesorregiao === region))) ? city
    : "municipio" in search || region ? "" : cityCode(leader?.id ?? "");
  const activeRegion = region || (city ? "" : towns.find((town) => town.id === activeCity)?.mesorregiao ?? "");
  const detail = (data?.unidades ?? []).find(({ id }) => id === value(search, "detalhe_territorio"));
  const levelsBase = omit(state, "nivel");

  return <>
    <SectionHeading title="Mapa de Força Eleitoral" subtitle="Onde estão concentrados seus votos e a força da sua votação." id="mapa-eleitoral" />
    {leadingRegion && <div className={styles.leader}>
      <div><p className={styles.kicker}>Principal reduto eleitoral · {metricYear}</p><h3>{leadingRegion[0]}</h3></div>
      <div><span className={styles.badge}>Maior base eleitoral</span><p><strong>{numberText(leadingRegion[1])}</strong> votos recebidos</p></div>
    </div>}
    <div className={styles.mapGrid}>
      <Panel title="Votação em Minas Gerais" subordinate>
        <div className={styles.mapFilters}>
          <ElectionSelector election={election} filters={state} field="eleicao" anchor="mapa-eleitoral" context="estadual" />
          <Filters base={levelsBase} label="Aplicar recorte" anchor="mapa-eleitoral">
            <Select name="nivel" label="Filtro territorial" options={levels} selected={level} />
          </Filters>
        </div>
        {data?.disponivel && geo?.features.length ? <>
          <TerritoryMap key={`${level}-${election}-${endpoint}`} label={`Distribuição da votação por ${level === "municipio" ? "município" : "mesorregião"}`}
            geo={geo} marks={voteMarks(data.unidades, election)} target={{ state, field: "detalhe_territorio" }} />
          <ElectionLegend election={election} />
          <details className={styles.details}><summary>Consultar territórios do mapa</summary>
            <Table title="Territórios do mapa eleitoral" headings={["Território", "Votos", "Detalhe"]} rows={data.unidades.map((unit) =>
              [unit.nome ?? "Área sem identificação", numberText(unit.votos), <Link prefetch={false} key={unit.id} href={dashboardHref({ ...state, detalhe_territorio: unit.id })}>Abrir detalhamento</Link>])} />
          </details>
        </> : <Notice>Mapa indisponível para este recorte.</Notice>}
      </Panel>
      <Panel title={`Indicadores de ${metricYear}`} subordinate>
        <div className={styles.metricStack}><Metrics items={[
          { label: "Município principal (Top 1)", value: leader?.nome ?? "—", ...(leader ? { note: `${numberText(leader.votos)} votos` } : {}) },
          { label: "Dependência do reduto principal", value: voteShare(leader?.votos, total),
            ...(total != null && total > 0 && (leader?.votos ?? 0) / total > 0.3 ? { note: "Alerta de concentração acima de 30%" } : {}) },
          { label: "Penetração territorial", value: hasData ? `${numberText(positive.length)} de ${numberText(towns.length || municipal?.unidades.length)}` : "—", note: "Municípios com votos" },
          { label: "Densidade média por município", value: numberText(total != null && positive.length ? total / positive.length : null), note: "Entre municípios com votos" },
        ]} /></div>
        {metricYear !== "2026" && hasData && ranking.length < (municipal?.unidades.length ?? 0) && <p className={styles.description}>O histórico está disponível para parte dos municípios neste recorte.</p>}
      </Panel>
    </div>

    <SectionHeading title="Votação por Bairros dentro dos municípios" subtitle="Votos por bairro no município selecionado." id="mapa-bairros" />
    <LocalVotePanels endpoint={endpoint} town={activeCity} election={localElection} state={{ ...state, municipio: activeCity, mesorregiao: activeRegion }}
      towns={towns} statewide={localYear === metricYear ? municipal : undefined} />
    <ConcentrationPanel data={concentration} />

    {detail && <DetailDialog title={`Detalhamento territorial — ${detail.nome ?? "Território"}`} closeHref={dashboardHref(state)}>
      <TerritoryDetails endpoint={endpoint} unit={detail} level={level} metricYear={metricYear} municipalities={ranking} towns={towns} />
    </DetailDialog>}
  </>;
}

async function TerritoryDetails({ endpoint, unit, level, metricYear, municipalities: rows, towns }: {
  endpoint: string; unit: ElectoralUnit; level: Level; metricYear: Election; municipalities: ElectoralUnit[]; towns: Municipality[];
}) {
  let items: { id: string; nome: string | null; votos: number | null }[];
  if (level === "mesorregiao") {
    const members = new Set(towns.filter(({ mesorregiao }) => regionId(mesorregiao) === unit.id).map(({ id }) => id));
    items = rows.filter(({ id }) => members.has(id));
  } else {
    const response = cityCode(unit.id) ? await municipalVotes(endpoint, unit.id, metricYear) : null;
    items = localRanking(response);
  }
  const total = totalVotes(items);
  return <>
    <p className={styles.description}>{metricYear} · {level === "mesorregiao" ? "Municípios da mesorregião" : "Bairros com registros de votação"}</p>
    <Bars label="Votação por território" items={items.map((row) => ({
      key: row.id, label: row.nome ?? "Área sem identificação", value: row.votos,
      formatted: `${numberText(row.votos)} votos · ${voteShare(row.votos, total)}`,
    }))} />
  </>;
}

async function LocalVotePanels({ endpoint, town, election, state, towns, statewide: existingStatewide }: {
  endpoint: string; town: string; election: Election; state: Filter; towns: Municipality[]; statewide: Territory | null | undefined;
}) {
  const view = town ? municipalVotes(endpoint, town, election) : null;
  const [map, stats, statewide] = await Promise.all([
    view,
    town && election === "projecao-2030" ? municipalVotes(endpoint, town, "2026") : view,
    existingStatewide !== undefined ? existingStatewide : town ? statewideVotes(endpoint, "municipio", election === "projecao-2030" ? "2026" : election) : null,
  ]);
  const rows = localRanking(stats);
  const withVotes = rows.filter(({ votos }) => votos > 0);
  const leader = withVotes[0];
  const indicators = stats?.resumo_bairros;
  const reportedVotes = indicators?.total_bairros ?? totalVotes(rows);
  const cityTotal = indicators?.total_municipio ?? statewide?.unidades.find(({ id }) => id === town)?.votos ?? null;
  const totals = totalVotes(statewide?.unidades ?? []);
  const leadingTown = knownVotes(statewide?.unidades ?? []).find(({ votos }) => (votos ?? 0) > 0)?.id;
  const localShare = indicators ? percent(indicators.fracao_votacao_candidato == null ? null : indicators.fracao_votacao_candidato * 100) : voteShare(cityTotal, totals);
  const leaderShare = indicators ? percent(indicators.fracao_bairro_lider == null ? null : indicators.fracao_bairro_lider * 100) : voteShare(leader?.votos, reportedVotes);
  const boroughCount = indicators?.bairros_com_votos ?? (rows.length ? withVotes.length : null);
  const boroughLeader = indicators?.bairro_lider ?? leader?.nome;
  const boroughLeaderVotes = indicators?.votos_bairro_lider ?? leader?.votos;
  const year = election === "projecao-2030" ? "2026" : election;
  const actualRegion = state.mesorregiao ?? "";
  return <div className={styles.mapGrid}>
    <Panel title={map?.municipio.nome ?? "Mapa de votação por bairros"} subordinate>
      <ElectionSelector election={election} filters={state} field="eleicao_bairro" anchor="mapa-bairros" context="de bairros" />
      {towns.length > 0 && <Filters base={omit(state, "municipio", "mesorregiao")} label="Aplicar município" anchor="mapa-bairros">
        <MunicipalityFields key={`${town}-${actualRegion}`} towns={towns} selectedCity={town} selectedRegion={actualRegion} />
      </Filters>}
      {map?.disponivel && map.geojson.features.length ? <>
        <TerritoryMap key={`${town}-${election}`} label={`Votação em ${map.municipio.nome}`} geo={map.geojson}
          marks={voteMarks(map.unidades, election, true)} outline={map.contorno} />
        <ElectionLegend election={election} />
      </> : <Notice>{town ? "Mapa de votos por bairro indisponível para este município e eleição." : "Selecione uma mesorregião e um município."}</Notice>}
      {rows.length > 0 && <details className={styles.details}><summary>Ver votação por bairro</summary>
        <Table title="Votos por bairro" headings={["Bairro", "Votos", "Participação"]} rows={rows.map((row) =>
          [row.nome, numberText(row.votos), voteShare(row.votos, reportedVotes)])} />
      </details>}
    </Panel>
    <Panel title={`Indicadores do município · ${year}`} subordinate>
      <div className={styles.metricStack}><Metrics items={[
        { label: "Total de votos no município", value: numberText(cityTotal),
          ...(town && localShare !== "—" ? { note: `${localShare} da votação${indicators ? " por bairros" : " estadual"}${town === leadingTown ? " · Município com mais votos" : ""}` } : {}) },
        { label: "Bairro principal (Top 1)", value: boroughLeader ?? "—", ...(boroughLeaderVotes != null ? { note: `${numberText(boroughLeaderVotes)} votos` } : {}) },
        { label: "Dependência do bairro principal", value: leaderShare },
        { label: "Penetração por bairros", value: numberText(boroughCount), note: "Bairros com votos" },
        { label: "Densidade média por bairro", value: numberText(boroughCount && reportedVotes != null ? reportedVotes / boroughCount : null) },
      ]} /></div>
    </Panel>
  </div>;
}
