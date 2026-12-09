import Link from "next/link";

import { dashboardData, type GeoJSON, type Impact, type ImpactClass, type LocalImpact } from "@/lib/dashboard-api";

import { categoryColors, chartColors } from "./chart-theme";
import { cityCode, dashboardHref, decimalText, money, numberText, percent, value, type Filter } from "./dashboard-state";
import { Filters, Metrics, Notice, Panel, SectionHeading, Table } from "./dashboard-ui";
import { DetailDialog } from "./detail-dialog";
import type { PanelProps } from "./electoral-panels";
import { municipalities } from "./territory-data";
import { RaioxTerritoryMap as TerritoryMap } from "./raiox-territory-map";
import { ImpactCitySearch } from "./impact-city-search";
import styles from "./dashboard.module.css";
import impactStyles from "./impact.module.css";

const strengthClasses: Record<string, { label: string; color: string; description: string }> = {
  "Máquina eficiente": { label: "Alianças de alto retorno", color: chartColors.positive, description: "Prefeitos ou vereadores aliados em municípios com participação eleitoral acima da referência." },
  "Traição ou máquina inoperante": { label: "Acordos sem entrega", color: chartColors.negative, description: "Capital político local alto e participação eleitoral abaixo da referência." },
  "Voto orgânico / opinião": { label: "Votação própria", color: chartColors.data, description: "Participação eleitoral alta apesar do menor capital político local." },
  "Sem penetração": { label: "Zonas neutras", color: chartColors.other, description: "Capital político e votação insuficientes para indicar uma base forte." },
};

const amendmentClasses: typeof strengthClasses = {
  "Reduto Atendido": { label: "Base priorizada", color: categoryColors[0], description: "Votação relevante e emendas destinadas ao município." },
  Investimento: { label: "Aposta política", color: chartColors.positive, description: "Emendas em municípios que ainda não são grandes redutos." },
  "Reduto Desassistido": { label: "Base em risco", color: chartColors.warning, description: "Votação relevante com poucas ou nenhuma emenda." },
  "Sem Expressão": { label: "Presença pontual", color: categoryColors[1], description: "Baixa expressão eleitoral e atuação parlamentar pontual." },
  "Votos sem emendas": { label: "Votação orgânica", color: categoryColors[3], description: "Votos registrados sem emendas destinadas ao município." },
  "Sem votos nem emendas": { label: "Território neutro", color: chartColors.other, description: "Municípios sem votos nem emendas registradas neste recorte." },
};

function categoryDetails(group: string, entries: typeof strengthClasses) {
  return entries[group] ?? { label: group, color: chartColors.other, description: "Classificação informada na base." };
}

function ClassCards({ groups, catalog, active, state }: { groups: ImpactClass[]; catalog: typeof strengthClasses; active?: string; state?: Filter }) {
  if (!groups.length) return <Notice>Classes indisponíveis para esta candidatura.</Notice>;

  return <ul className={impactStyles.classes}>{groups.map((group) => {
    const details = categoryDetails(group.classe, catalog);
    const contents = <>
      <span className={impactStyles.classHeading}><strong><i style={{ backgroundColor: details.color }} />{details.label}</strong>{state && <span className={impactStyles.filterHint}>{active === group.classe ? "Remover filtro" : "Filtrar mapa"}</span>}</span>
      <span className={impactStyles.classNumbers}><span><b>{numberText(group.municipios)}</b> cidades</span><span><b>{percent(group.fracao_dos_votos * 100)}</b> dos votos</span></span>
      {group.municipio_lider && <span className={impactStyles.leader}>Cidade-chave <strong>{group.municipio_lider}</strong><span>{numberText(group.votos_no_lider)} votos</span></span>}
      <span className={impactStyles.classDescription}>{details.description}</span>
    </>;
    return <li key={group.classe} data-active={active === group.classe || undefined}>
      {state ? <Link className={impactStyles.classContent} prefetch={false} aria-current={active === group.classe ? "true" : undefined}
        href={`${dashboardHref({ ...state, classe: active === group.classe ? "" : group.classe })}#forca-local`}>{contents}</Link>
        : <div className={impactStyles.classContent}>{contents}</div>}
    </li>;
  })}</ul>;
}

export async function ImpactPanel({ endpoint, city, filters, search }: PanelProps) {
  const [data, geo, towns] = await Promise.all([
    dashboardData<Impact>(`${endpoint}/impacto`), dashboardData<GeoJSON>("geografia/malhas/municipios"), municipalities(),
  ]);
  const active = value(search, "classe").slice(0, 120);
  const state = { ...filters, classe: active };
  const strengthCity = cityCode(value(search, "forca_cidade")) || (value(search, "mapa") === "forca" ? city : "");
  const amendmentsCity = cityCode(value(search, "emendas_cidade")) || (value(search, "mapa") === "emendas" ? city : "");
  const openCity = strengthCity || amendmentsCity;
  const mode = strengthCity ? "forca" : "emendas";
  const strengthMarks = Object.fromEntries((data?.forca_local ?? []).map((row) => {
    const details = categoryDetails(row.classe, strengthClasses);
    return [row.codigo_ibge, {
      name: row.municipio,
      color: active && row.classe !== active ? chartColors.context : details.color,
      detail: [details.label, `${numberText(row.votos)} votos`, `Capital político: ${decimalText(row.capital_local)}`,
        `Participação no município: ${percent(row.participacao_pct)}`, `Referência estadual: ${percent(data?.referencia_estadual_pct)}`],
    }];
  }));
  const amendmentMarks = Object.fromEntries((data?.atuacao_parlamentar ?? []).map((row) => {
    const details = categoryDetails(row.categoria, amendmentClasses);
    return [row.codigo_ibge, { name: row.municipio, color: details.color,
      detail: [details.label, `${numberText(row.votos)} votos`, `Emendas: ${money(row.valor_emendas)}`, `Retorno: ${money(row.reais_por_voto)} por voto`] }];
  }));
  const summary = data?.resumo_emendas;

  return <div className={impactStyles.root}>
    <SectionHeading title="Força da política local" subtitle="Veja a relação entre alianças municipais e a votação da candidatura." id="forca-local" />
    <div className={impactStyles.mapGrid}>
      <Panel title="Capital político e participação eleitoral" subordinate action={towns.length > 0 && (
        <Filters base={state} label="Consultar força local">
          <ImpactCitySearch key={strengthCity} name="forca_cidade" label="Município da força local" options={towns} selected={strengthCity} />
        </Filters>
      )}>
        {geo?.features.length && data?.forca_local.length ? <TerritoryMap label="Mapa da força política local" geo={geo} marks={strengthMarks}
          target={{ state, field: "forca_cidade" }} selected={strengthCity} /> : <Notice>Força política local indisponível para esta candidatura.</Notice>}
        <p className={styles.description}>A classificação compara capital político local acima de 50 pontos e participação eleitoral com a referência estadual de {percent(data?.referencia_estadual_pct)}.</p>
      </Panel>
      <Panel title="Classes de força local" subordinate>
        <ClassCards groups={data?.classes_forca_local ?? []} catalog={strengthClasses} active={active} state={state} />
      </Panel>
    </div>

    <SectionHeading title="Mapa da atuação parlamentar de acordo com os votos" subtitle="Índice de retorno parlamentar por município, em reais de emendas por voto." id="atuacao-parlamentar" />
    <div className={impactStyles.mapGrid}>
      <Panel title="Emendas e votação por município" subordinate action={towns.length > 0 && (
        <Filters base={state} label="Consultar emendas">
          <ImpactCitySearch key={amendmentsCity} name="emendas_cidade" label="Município das emendas" options={towns} selected={amendmentsCity} />
        </Filters>
      )}>
        <Metrics items={[
          { label: "Taxa de reciprocidade", value: percent(summary ? summary.reciprocidade * 100 : null), note: "Percentual de emendas nos três maiores redutos" },
          { label: "Maior beneficiado (R$)", value: money(summary?.valor_maior_beneficiado),
            ...(summary?.maior_beneficiado ? { note: `${summary.maior_beneficiado} · ${numberText(summary.votos_maior_beneficiado)} votos` } : {}) },
          { label: "Média R$/Voto", value: money(summary?.media_reais_por_voto) },
        ]} />
        {geo?.features.length && data?.atuacao_parlamentar.length ? <TerritoryMap label="Mapa de atuação parlamentar" geo={geo} marks={amendmentMarks}
          target={{ state, field: "emendas_cidade" }} selected={amendmentsCity} /> : <Notice>Atuação parlamentar indisponível para esta candidatura.</Notice>}
      </Panel>
      <Panel title="Classes de retorno parlamentar" subordinate>
        <ClassCards groups={data?.categorias_emendas ?? []} catalog={amendmentClasses} />
      </Panel>
    </div>
    {openCity && <ImpactDetails endpoint={endpoint} code={openCity} mode={mode} state={state} geo={geo} summary={data} />}
  </div>;
}

async function ImpactDetails({ endpoint, code, mode, state, geo, summary }: {
  endpoint: string; code: string; mode: "forca" | "emendas"; state: Filter; geo: GeoJSON | null; summary: Impact | null;
}) {
  const local = await dashboardData<LocalImpact>(`${endpoint}/impacto/${code}`);
  const name = local?.municipio.nome ?? "Município";
  const elected = local?.forca_local;
  const action = local?.atuacao_parlamentar;
  const strength = summary?.forca_local.find(({ codigo_ibge }) => codigo_ibge === code);
  const territory = geo?.features.find(({ properties }) => properties.id === code);
  const category = mode === "forca" ? strength?.classe : action?.categoria;
  const details = category ? categoryDetails(category, mode === "forca" ? strengthClasses : amendmentClasses) : null;

  return <DetailDialog title={mode === "forca" ? `Força política local — ${name}` : `Emendas destinadas ao município — ${name}`}
    closeHref={dashboardHref(state)}>
    {details && <><span className={styles.badge}>{details.label}</span><p className={styles.description}>{details.description}</p></>}
    {mode === "forca" ? elected ? <>
      <Metrics items={[
        { label: "Votos recebidos", value: numberText(elected.votos) },
        { label: "Participação municipal", value: percent(elected.participacao_pct) },
        { label: "Referência estadual", value: percent(summary?.referencia_estadual_pct) },
        { label: "Capital político local", value: decimalText(elected.capital_local) },
      ]} />
      <div className={styles.gridTwo}>
        <div className={styles.inset}>
          {territory && <TerritoryMap label={`Contorno de ${name}`} geo={{ features: [territory] }}
            marks={{ [code]: { color: details?.color ?? chartColors.other, name, detail: details?.label ?? "Classificação indisponível" } }} />}
          <Metrics items={[
            { label: "Partido do prefeito", value: elected.partido_prefeito ?? "—", note: elected.vinculo_prefeito ?? "" },
            { label: "Vereadores aliados", value: `${numberText(elected.vereadores_aliados)} de ${numberText(elected.vereadores)}` },
            { label: "Ano-base dos eleitos", value: elected.ano_base_eleitos?.toString() ?? "—" },
          ]} />
        </div>
        <div className={styles.inset}>
          <h3>Prefeitura e Câmara</h3>
          <Table title="Representantes locais" headings={["Nome", "Cargo", "Partido", "Vínculo", "Afinidade"]}
            rows={elected.eleitos.map((row) => [row.nome ?? "—", row.cargo ?? "—", row.partido ?? "—", row.vinculo ?? "—", decimalText(row.afinidade)])} />
        </div>
      </div>
    </> : <Notice>Força política local indisponível para este município.</Notice> : <>
      <Metrics items={[
        { label: "Votos", value: numberText(action?.votos) },
        { label: "Total de emendas", value: money(action?.valor_emendas) },
        { label: "Retorno em R$/voto", value: money(action?.reais_por_voto) },
      ]} />
      <Table title="Emendas por finalidade e tipo de indicação" headings={["Finalidade", "Tipo de indicação", "Indicações", "Valor indicado"]}
        rows={(local?.emendas ?? []).map((row) => [row.finalidade, row.tipo_indicacao, numberText(row.indicacoes), money(row.valor_indicado)])} />
      <p className={styles.description}>Valores indicados e pagamentos efetivos podem diferir.</p>
    </>}
  </DetailDialog>;
}
