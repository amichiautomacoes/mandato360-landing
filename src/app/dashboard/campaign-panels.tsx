import Link from "next/link";

import { dashboardData, type Dre, type GeoJSON, type Impact, type LocalImpact } from "@/lib/dashboard-api";

import { dashboardHref, money, numberText, percent, titleText, value, type Filter } from "./dashboard-state";
import { Filters, Metrics, Notice, Panel, Select, Table } from "./dashboard-ui";
import { municipalities, type PanelProps } from "./electoral-panels";
import { TerritoryMap } from "./territory-map";
import styles from "./dashboard.module.css";

const modes = [{ id: "forca", nome: "Força política local" }, { id: "emendas", nome: "Atuação parlamentar" }];
const classColors = ["#63cbac", "#d98181", "#69aaf1", "#657487", "#d8ba74", "#9bace0"];
const classNames: Record<string, string> = {
  "Máquina eficiente": "Alianças de alto retorno",
  "Traição ou máquina inoperante": "Acordos sem entrega",
  "Voto orgânico / opinião": "Votação própria",
  "Sem penetração": "Zonas neutras",
};

export async function ImpactPanel({ endpoint, city, filters, search }: PanelProps) {
  const mode = value(search, "mapa") === "emendas" ? "emendas" : "forca";
  const [data, geo, towns, local] = await Promise.all([
    dashboardData<Impact>(`${endpoint}/impacto`), dashboardData<GeoJSON>("geografia/malhas/municipios"),
    municipalities(), city ? dashboardData<LocalImpact>(`${endpoint}/impacto/${city}`) : null,
  ]);
  const categories = (mode === "forca" ? data?.classes_forca_local : data?.categorias_emendas) ?? [];
  const colors = new Map(categories.map(({ classe }, index) => [classe, classColors[index % classColors.length] ?? "#657487"]));
  const selected = value(search, "classe");
  const state = { ...filters, mapa: mode, classe: selected };
  const rows = mode === "forca" ? data?.forca_local.map((row) => ({ ...row, group: row.classe }))
    : data?.atuacao_parlamentar.map((row) => ({ ...row, group: row.categoria }));
  const marks = Object.fromEntries((rows ?? []).map((row) => [row.codigo_ibge, {
    color: selected && selected !== row.group ? "#223344" : colors.get(row.group) ?? "#657487",
    detail: `${classNames[row.group] ?? titleText(row.group)} · ${numberText(row.votos)} votos`,
  }]));

  return <>
    {mode === "emendas" && data?.resumo_emendas && <Metrics items={[
      { label: "Taxa de reciprocidade", value: percent(data.resumo_emendas.reciprocidade * 100) },
      { label: "Maior beneficiado", value: data.resumo_emendas.maior_beneficiado ?? "—", note: money(data.resumo_emendas.valor_maior_beneficiado) },
      { label: "Média de reais por voto", value: money(data.resumo_emendas.media_reais_por_voto) },
    ]} />}
    <div className={styles.mapGrid}>
      <Panel title={mode === "forca" ? "Força política local" : "Mapa da atuação parlamentar"} action={
        <Filters base={{ ...filters, municipio: city }} label="Atualizar mapa">
          <Select name="mapa" label="Indicador" options={modes} selected={mode} />
        </Filters>
      }>
        {geo?.features.length && rows?.length ? <TerritoryMap label="Indicadores de impacto político por município" geo={geo}
          marks={marks} filter={state} selected={city} /> : <Notice>Mapa de impacto indisponível para a candidatura.</Notice>}
      </Panel>
      <Panel title="Classes do mapa">
        {categories.length ? <ul className={styles.categoryList}>{categories.map((category) => (
          <li key={category.classe}>
            <Link aria-current={selected === category.classe ? "true" : undefined} prefetch={false} href={dashboardHref({ ...state, municipio: city, classe: selected === category.classe ? "" : category.classe })}>
              <i style={{ backgroundColor: colors.get(category.classe) }} />
              <span><strong>{classNames[category.classe] ?? titleText(category.classe)}</strong>
                <small>{numberText(category.municipios)} municípios · {percent(category.fracao_dos_votos * 100)} dos votos</small></span>
            </Link>
          </li>
        ))}</ul> : <Notice>Sem classes disponíveis.</Notice>}
      </Panel>
    </div>
    <Panel title="Indicadores do município" id="municipio" action={towns.length > 0 && (
      <Filters base={state} label="Abrir município">
        <Select name="municipio" label="Município" options={[{ id: "", nome: "Selecione um município" }, ...towns]} selected={city} />
      </Filters>
    )}>
      {local && (local.forca_local || local.atuacao_parlamentar) ? <>
        <h3 className={styles.persona}>{local.municipio.nome}</h3>
        {local.forca_local && <>
          <Metrics items={[
            { label: "Capital político", value: numberText(local.forca_local.capital_local) },
            { label: "Participação nos votos", value: percent(local.forca_local.participacao_pct) },
            { label: "Partido do prefeito", value: local.forca_local.partido_prefeito ?? "—" },
            { label: "Vereadores aliados", value: numberText(local.forca_local.vereadores_aliados) },
          ]} />
          <details className={styles.details}><summary>Ver representantes locais</summary>
            <Table title="Representantes do município" headings={["Nome", "Cargo", "Partido", "Vínculo"]}
              rows={local.forca_local.eleitos.map((row) => [row.nome, row.cargo, row.partido, row.vinculo].map((item) => item ?? "—"))} />
          </details>
        </>}
        {local.atuacao_parlamentar && <p className={styles.description}>{titleText(local.atuacao_parlamentar.categoria)} · {money(local.atuacao_parlamentar.valor_emendas)} em emendas</p>}
        {local.emendas?.length ? <details className={styles.details}><summary>Ver emendas por finalidade</summary>
          <Table title="Emendas do município" headings={["Finalidade", "Tipo", "Indicações", "Valor"]}
            rows={local.emendas.map((row) => [row.finalidade, row.tipo_indicacao, numberText(row.indicacoes), money(row.valor_indicado)])} />
        </details> : null}
      </> : <Notice>{city ? "Indicadores indisponíveis para este município." : "Selecione um município para consultar os indicadores."}</Notice>}
    </Panel>
  </>;
}

const donorTypes = [{ id: "imediato", nome: "Imediato" }, { id: "originario", nome: "Originário" }];
const donorCount = [{ id: "true", nome: "10 maiores" }, { id: "false", nome: "Todos" }];
const grouping = [{ id: "categoria", nome: "Categoria" }, { id: "fornecedor", nome: "Fornecedor" }];
const execution = [{ id: "global", nome: "Global" }, ...grouping];

function preserve(state: Filter, omitted: string[]) {
  return Object.fromEntries(Object.entries(state).filter(([key]) => !omitted.includes(key)));
}

export async function DrePanel({ endpoint, filters, search }: PanelProps) {
  const options = {
    tipo_doador: value(search, "tipo_doador") === "originario" ? "originario" : "imediato",
    top10: value(search, "top10") === "false" ? "false" : "true",
    situacao_atribuicao: value(search, "situacao_atribuicao").slice(0, 100),
    recorte_execucao: execution.find((item) => item.id === value(search, "recorte_execucao"))?.id ?? "global",
    grupo_execucao: /^[0-9a-f]{64}$/.test(value(search, "grupo_execucao")) ? value(search, "grupo_execucao") : "",
    recorte_destino: value(search, "recorte_destino") === "fornecedor" ? "fornecedor" : "categoria",
    fonte: value(search, "fonte").slice(0, 120),
  };
  const state = { ...filters, ...options };
  const query = new URLSearchParams(Object.entries(options).filter(([, item]) => item));
  const data = await dashboardData<Dre>(`${endpoint}/dre`, query);
  if (!data) return <Panel title="DRE Campanha"><Notice>Dados financeiros indisponíveis para a candidatura.</Notice></Panel>;

  const { balanco, doadores, execucao, recursos, disponibilidade } = data;
  return <>
    <Panel title="Balanço da campanha">
      {disponibilidade.balanco ? <Metrics items={[
        { label: "Receitas declaradas", value: money(balanco.receita_total) },
        { label: "Despesas pagas", value: money(balanco.despesa_paga) },
        { label: "Resultado", value: money(balanco.resultado) },
        { label: "Saldo a pagar", value: money(balanco.saldo_a_pagar) },
        { label: "Receita financeira", value: money(balanco.receita_financeira) },
        { label: "Receita estimável", value: money(balanco.receita_estimavel) },
        { label: "Despesas contratadas", value: money(balanco.despesa_contratada) },
        { label: "Comprometimento", value: percent(balanco.comprometimento_pct) },
      ]} /> : <Notice>Balanço indisponível para a candidatura.</Notice>}
    </Panel>
    <Panel title="Concentração de doadores" action={disponibilidade.doadores && (
      <Filters base={preserve(state, ["tipo_doador", "top10", "situacao_atribuicao"])} label="Filtrar doadores">
        <Select name="tipo_doador" label="Tipo de doador" options={donorTypes} selected={options.tipo_doador} />
        <Select name="top10" label="Exibir" options={donorCount} selected={options.top10} />
        <Select name="situacao_atribuicao" label="Atribuição" selected={options.situacao_atribuicao}
          options={[{ id: "", nome: "Todas" }, ...doadores.situacoes_disponiveis.map((id) => ({ id, nome: titleText(id) }))]} />
      </Filters>
    )}>
      {disponibilidade.doadores ? <>
        <Metrics items={[
          { label: "Maior doador", value: doadores.maior_doador ?? "—", note: money(doadores.valor_maior_doador) },
          { label: "Concentração nos 10 maiores", value: percent(doadores.concentracao_top10_pct) },
          { label: "Cobertura da atribuição", value: percent(doadores.cobertura_pct) },
        ]} />
        <Table title="Ranking de doadores" headings={["Doador", "Valor atribuído", "Participação na receita"]}
          rows={doadores.ranking.map((row) => [`${row.rank}. ${row.nome}`, money(row.valor_atribuido), percent(row.pct_receita_total)])} />
      </> : <Notice>Ranking de doadores indisponível.</Notice>}
    </Panel>
    <Panel title="Execução das despesas" action={disponibilidade.execucao && (
      <Filters base={preserve(state, ["recorte_execucao", "grupo_execucao"])} label="Atualizar recorte">
        <Select name="recorte_execucao" label="Agrupar por" options={execution} selected={options.recorte_execucao} />
      </Filters>
    )}>
      {disponibilidade.execucao ? <>
        {execucao.grupos.length > 0 && <Filters base={preserve(state, ["grupo_execucao"])} label="Filtrar execução">
          <Select name="grupo_execucao" label="Grupo de despesas" options={[{ id: "", nome: "Todos" }, ...execucao.grupos]} selected={execucao.grupo_selecionado ?? ""} />
        </Filters>}
        <Metrics items={[
          { label: "Contratado", value: money(execucao.total_contratado) },
          { label: "Pago", value: money(execucao.total_pago) },
          { label: "Taxa de execução", value: percent(execucao.taxa_execucao_pct) },
          { label: "Saldo em aberto", value: money(execucao.saldo_em_aberto) },
        ]} />
        <Table title="Comparação da execução" headings={["Grupo", "Contratado", "Pago"]}
          rows={execucao.comparacao.map((row) => [row.grupo.nome, money(row.total_contratado), money(row.total_pago)])} />
        {execucao.comparacao_omitidos > 0 && <p className={styles.description}>{numberText(execucao.comparacao_omitidos)} grupos fora da comparação.</p>}
      </> : <Notice>Execução das despesas indisponível.</Notice>}
    </Panel>
    <Panel title="Origem e destino dos recursos" action={disponibilidade.destino && (
      <Filters base={preserve(state, ["recorte_destino", "fonte"])} label="Filtrar recursos">
        <Select name="recorte_destino" label="Agrupar destino por" options={grouping} selected={options.recorte_destino} />
        <Select name="fonte" label="Fonte dos recursos" options={[{ id: "", nome: "Todas" }, ...recursos.fontes_disponiveis]} selected={options.fonte} />
      </Filters>
    )}>
      <div className={styles.gridTwo}>
        <div className={styles.inset}><h3>Origens</h3><Table title="Fontes da receita" headings={["Fonte", "Receita", "Pago", "Utilização"]}
          rows={recursos.fontes.map((row) => [row.nome, money(row.receita_total), money(row.despesa_paga), percent(row.taxa_utilizacao_financeira_pct)])} /></div>
        <div className={styles.inset}><h3>Destinos</h3><Table title="Destino dos recursos" headings={["Destino", "Pago", "Participação"]}
          rows={recursos.destino.map((row) => [row.descricao, money(row.valor_pago), percent(row.pct_total_pago)])} /></div>
      </div>
    </Panel>
  </>;
}
