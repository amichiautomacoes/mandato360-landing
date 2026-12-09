import { Suspense } from "react";

import {
  dashboardData, type Dna, type Expansion, type GeoJSON, type LocalExpansion, type Municipality,
} from "@/lib/dashboard-api";

import { MunicipalityFields } from "./dashboard-controls";
import { DnaGauge } from "./dna-charts";
import { cityCode, demographicDimensions as dimensions, numberText, omit, percent, titleText, value, type Filter } from "./dashboard-state";
import { Filters, Metrics, Notice, Panel, SectionHeading, Select, Table } from "./dashboard-ui";
import { DnaDistribution } from "./dna-distribution";
import type { PanelProps } from "./electoral-panels";
import { municipalities, opportunityClasses, opportunityMark } from "./territory-data";
import { RaioxTerritoryMap as TerritoryMap } from "./raiox-territory-map";
import styles from "./dashboard.module.css";
import dna from "./dna.module.css";

const general = "ELEITOR IDEAL";

function selectedRegion(raw: string, towns: Municipality[]) {
  return towns.some(({ mesorregiao }) => raw === mesorregiao) ? raw : "";
}

function selectedCity(code: string, region: string, towns: Municipality[]) {
  return towns.some((town) => town.id === code && (!region || town.mesorregiao === region)) ? code : "";
}

export async function DnaPanel({ endpoint, filters, search, city }: PanelProps) {
  const towns = await municipalities();
  const region = selectedRegion(value(search, "mesorregiao"), towns);
  const town = selectedCity(city, region, towns);
  const expansionRegion = selectedRegion(value(search, "exp_mesorregiao"), towns);
  const expansionTown = selectedCity(cityCode(value(search, "exp_municipio")), expansionRegion, towns);
  const profile = value(search, "perfil").slice(0, 120) || general;
  const localProfile = value(search, "perfil_bairro").slice(0, 120) || general;
  const state = { ...filters, municipio: town, mesorregiao: region, perfil: profile, perfil_bairro: localProfile,
    exp_municipio: expansionTown, exp_mesorregiao: expansionRegion };
  const query = new URLSearchParams();
  if (town) query.set("municipio", town);
  if (region && !town) query.set("mesorregiao", region);
  const [data, statewide] = await Promise.all([
    dashboardData<Dna>(`${endpoint}/dna`, query),
    query.size ? dashboardData<Dna>(`${endpoint}/dna`) : null,
  ]);
  const detail = data?.resumo_perfil?.trim();
  const attributes = data?.persona?.split(/[,;|]/).map((item) => item.trim()).filter(Boolean) ?? [];

  return <div className={dna.surface}>
    <SectionHeading title="Identidade da Base Eleitoral" subtitle="Quem é o eleitor-chave e quais atributos definem seu perfil." />
    <Panel title="Eleitor ideal do candidato" subordinate>
      {data && (data.eleitor_ideal.length || attributes.length) ? <>
        {attributes.length > 0 && <ul className={styles.attributeList}>{attributes.map((item) => <li key={item}>{item}</li>)}</ul>}
        {detail && detail.replace(/\.$/, "").toLowerCase() !== data.persona?.trim().replace(/\.$/, "").toLowerCase() && <p className={styles.profileSummary}>{detail}</p>}
        <div className={dna.idealGrid}>{data.eleitor_ideal.map(({ dimensao, categoria, percentual }) => (
          <div className={dna.ideal} key={dimensao}>
            <p className={styles.description}>{dimensions[dimensao] ?? titleText(dimensao)}</p>
            <h4>{categoria}</h4>
            <DnaGauge label={`Participação de ${categoria}`} value={percentual} />
          </div>
        ))}</div>
      </> : <Notice>Perfil geral indisponível para esta candidatura.</Notice>}
    </Panel>

    <SectionHeading title="Distribuição do Perfil do Eleitorado" subtitle="Distribuição demográfica estimada dos votos por município e perfil." id="distribuicao" />
    <Panel title="Distribuição demográfica" subordinate>
      {towns.length > 0 && <Filters base={omit(state, "mesorregiao", "municipio")} label="Filtrar distribuição" anchor="distribuicao">
        <MunicipalityFields key={`${region}-${town}`} towns={towns} selectedCity={town} selectedRegion={region} emptyLabel="Todos os municípios" />
      </Filters>}
      {data ? <DnaDistribution key={`${endpoint}-${region}-${town}`} data={data} reference={statewide?.distribuicao ?? data.distribuicao} /> : <Notice>Distribuição indisponível para este recorte.</Notice>}
      <p className={styles.description}>Os percentuais são estimativas de dimensões separadas. As categorias não representam cruzamentos de perfis.</p>
    </Panel>

    <SectionHeading title="Base eleitoral do candidato" subtitle="Quais perfis sustentam a candidatura e qual seu peso na votação." />
    <Panel title="Perfis da base eleitoral" subordinate>
      {data?.clusters.length ? <div className={dna.clusters}>{data.clusters.map((cluster) => <article className={dna.cluster} key={cluster.id}>
        <div className={dna.clusterHeader}><h4>{cluster.persona}</h4><span>{cluster.classificacao}</span></div>
        <p className={styles.description}>{cluster.motivo}</p>
        <Metrics items={[{ label: "Votos", value: numberText(cluster.votos) }, { label: "Participação na base", value: percent(cluster.percentual) }]} />
        <Table title={cluster.persona} headings={["Dimensão", "Categoria", "Participação"]} rows={cluster.demografia.map((item) =>
          [dimensions[item.dimensao] ?? titleText(item.dimensao), item.categoria, percent(item.percentual)])} />
      </article>)}</div> : <Notice>Perfis da base eleitoral indisponíveis.</Notice>}
    </Panel>

    <Suspense fallback={<Notice>Carregando o potencial demográfico…</Notice>}>
      <ExpansionPanels endpoint={endpoint} state={state} towns={towns} profile={profile} localProfile={localProfile} town={expansionTown} region={expansionRegion} />
    </Suspense>
  </div>;
}

function OpportunityClasses({ counts }: { counts: Record<string, number> }) {
  return <dl className={dna.opportunities}>{Object.entries(opportunityClasses).map(([id, { label, color }]) => (
    <div className={dna.opportunity} key={id}><dt><i style={{ background: color }} />{label}</dt><dd>{numberText(counts[id])}</dd></div>
  ))}</dl>;
}

async function ExpansionPanels({ endpoint, state, towns, profile, localProfile, town, region }: {
  endpoint: string; state: Filter; towns: Municipality[]; profile: string; localProfile: string; town: string; region: string;
}) {
  const expansion = `${endpoint}/dna/expansao`;
  const [data, geo, local] = await Promise.all([
    dashboardData<Expansion>(expansion, new URLSearchParams({ perfil: profile })),
    dashboardData<GeoJSON>("geografia/malhas/municipios"),
    town ? dashboardData<LocalExpansion>(`${expansion}/${town}`, new URLSearchParams({ perfil: localProfile })) : null,
  ]);
  const counts = Object.fromEntries(Object.keys(opportunityClasses).map((key) => [key, 0]));
  for (const unit of data?.municipios ?? []) {
    if (unit.classe && Object.hasOwn(counts, unit.classe)) counts[unit.classe] = (counts[unit.classe] ?? 0) + 1;
  }
  const localOptions = local?.perfis_disponiveis ?? data?.perfis_disponiveis ?? [general];

  return <>
    <SectionHeading title="Expansão Digital & Oportunidades" subtitle="Potencial de expansão por município, de acordo com o perfil eleitoral selecionado." id="expansao" />
    <div className={styles.mapGrid}>
      <Panel title="Potencial demográfico por município" subordinate action={(
        <Filters base={omit(state, "perfil")} label="Atualizar perfil" anchor="expansao">
          <Select name="perfil" label="Perfil para expansão" selected={profile} options={(data?.perfis_disponiveis ?? [general]).map((id) => ({ id, nome: titleText(id) }))} />
        </Filters>
      )}>
        {data?.municipios.length && geo?.features.length ? <TerritoryMap key={profile} label="Potencial demográfico dos municípios de Minas Gerais"
          geo={geo} marks={Object.fromEntries(data.municipios.map((unit) => [unit.id, opportunityMark(unit)]))}
          target={{ state: omit(state, "exp_mesorregiao"), field: "exp_municipio", anchor: "expansao-bairro" }} selected={town} />
          : <Notice>Mapa de expansão indisponível para este recorte.</Notice>}
        <div className={styles.classLegend} aria-label="Classes de oportunidade">{Object.values(opportunityClasses).map(({ label, color }) =>
          <span key={label}><i style={{ backgroundColor: color }} />{label}</span>)}</div>
      </Panel>
      <Panel title="Municípios por oportunidade" subordinate>
        {data?.municipios.length ? <OpportunityClasses counts={counts} /> : <Notice>Indicadores territoriais indisponíveis.</Notice>}
      </Panel>
    </div>

    <SectionHeading title="Oportunidades Digitais por Bairro" subtitle="Perfil demográfico e oportunidades dentro do município selecionado." id="expansao-bairro" />
    <div className={styles.mapGrid}>
      <Panel title={local?.municipio.nome ?? "Potencial dentro do município"} subordinate>
        {towns.length > 0 && <Filters base={omit(state, "perfil_bairro", "exp_mesorregiao", "exp_municipio")} label="Consultar oportunidades" anchor="expansao-bairro">
          <MunicipalityFields towns={towns} selectedCity={town} selectedRegion={region} cityName="exp_municipio" regionName="exp_mesorregiao" key={`${town}-${region}`} />
          <Select name="perfil_bairro" label="Perfil para expansão por bairro" selected={localProfile} options={localOptions.map((id) => ({ id, nome: titleText(id) }))} />
        </Filters>}
        {local?.disponivel && local.geojson.features.length ? <TerritoryMap key={`${town}-${localProfile}`} label={`Potencial demográfico em ${local.municipio.nome}`}
          geo={local.geojson} marks={Object.fromEntries(local.setores.map((unit) => [unit.id, opportunityMark(unit)]))} outline={local.contorno} />
          : <Notice>{town ? "Potencial intramunicipal indisponível para este recorte." : "Selecione um município para consultar as oportunidades locais."}</Notice>}
      </Panel>
      <Panel title="Bairros por oportunidade" subordinate>
        {local?.disponivel ? <OpportunityClasses counts={local.bairros_por_classe} /> : <Notice>Indicadores locais indisponíveis.</Notice>}
      </Panel>
    </div>
  </>;
}
