import type { ReactNode } from "react";

import { dashboardData, type Decimal, type Dre } from "@/lib/dashboard-api";

import { categoryColors, chartColors, sequentialColors } from "./chart-theme";
import { DreComparisons as Comparisons, DreDonut as Donut, DreGauge as Gauge, DreStages as Stages } from "./dre-charts";
import { decimalText, money, numberText, omit, percent, titleText, value, type Filter } from "./dashboard-state";
import { Filters, Metrics, Notice, Panel, SectionHeading, Select, Table } from "./dashboard-ui";
import type { PanelProps } from "./electoral-panels";
import styles from "./dashboard.module.css";

const donorTypes = [{ id: "imediato", nome: "Imediato" }, { id: "originario", nome: "Originário" }];
const donorCount = [{ id: "true", nome: "10 maiores" }, { id: "false", nome: "Todos" }];
const grouping = [{ id: "categoria", nome: "Categoria" }, { id: "fornecedor", nome: "Fornecedor" }];
const execution = [{ id: "global", nome: "Global" }, ...grouping];
const comparisons = [{ label: "Contratado", color: categoryColors[0] }, { label: "Pago", color: categoryColors[1] }];

function amount(value: Decimal | undefined) {
  return value == null ? null : Number(value);
}

function FinancialCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className={styles.financialCard} aria-label={title}>
    <h4>{title}</h4>
    <div>{children}</div>
  </section>;
}

function FinancialIndicator({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return <div className={styles.financialIndicator}>
    <h5>{label}</h5>
    <strong>{value}</strong>
    {children && <p className={styles.description}>{children}</p>}
  </div>;
}

function Balance({ balance }: { balance: Dre["balanco"] }) {
  const net = amount(balance.resultado);
  const fundraising = [
    { label: "Entrada financeira", value: amount(balance.receita_financeira), formatted: money(balance.receita_financeira) },
    { label: "Bens e serviços (estimável)", value: amount(balance.receita_estimavel), formatted: money(balance.receita_estimavel) },
  ];
  const stages = [
    { label: "Receita total", value: balance.receita_total },
    { label: "Receita financeira", value: balance.receita_financeira },
    { label: "Despesa contratada", value: balance.despesa_contratada },
    { label: "Despesa paga", value: balance.despesa_paga },
  ];
  return <>
    <div className={styles.metricGrid}>
      <FinancialCard title="Arrecadação (Receitas)">
        <FinancialIndicator label="Dinheiro / Espécie" value={money(balance.receita_financeira)}>Receita financeira disponível para caixa.</FinancialIndicator>
        <FinancialIndicator label="Bens e serviços doados" value={money(balance.receita_estimavel)}>Receita estimável, sem entrada de dinheiro em caixa.</FinancialIndicator>
      </FinancialCard>
      <FinancialCard title="Compromissos (Despesas)">
        <FinancialIndicator label="Despesas contratadas" value={money(balance.despesa_contratada)}>Obrigações assumidas pela campanha.</FinancialIndicator>
        <FinancialIndicator label="Despesas pagas" value={money(balance.despesa_paga)}>Pagamentos já executados.</FinancialIndicator>
      </FinancialCard>
      <FinancialCard title="Liquidez & Saúde do Caixa">
        <FinancialIndicator label="Saldo líquido / Resultado" value={money(balance.resultado)}>
          {net == null ? "Receita financeira menos despesas pagas." : net > 0 ? "Caixa positivo" : net < 0 ? "Déficit temporário de liquidez" : "Caixa equilibrado"}
        </FinancialIndicator>
        <FinancialIndicator label="Saldo a pagar" value={money(balance.saldo_a_pagar)}>Despesas contratadas menos despesas pagas.</FinancialIndicator>
      </FinancialCard>
    </div>
    <div className={styles.gridTwo}>
      <Panel title="Composição das Receitas" subordinate>
        {fundraising.every(({ value }) => value != null && value >= 0) ? <Donut label="Composição das receitas"
          center={money(fundraising.reduce((sum, row) => sum + (row.value ?? 0), 0))} caption="Receitas"
          slices={fundraising.map((row, index) => ({ ...row, value: row.value ?? 0, color: categoryColors[index] ?? chartColors.other,
            formatted: row.formatted, percentage: percent(balance.composicao_receita_pct?.[index ? "estimavel" : "financeira"]) }))} />
          : <Notice>Composição das receitas indisponível.</Notice>}
        <p className={styles.description}>Bens e serviços doados integram a receita estimável e não representam entrada de caixa.</p>
      </Panel>
      <div className={styles.stackedPanels}>
        <Panel title="DRE Simplificada da Campanha" subordinate>
          {balance.funil_disponivel ? <Stages label="Funil financeiro da campanha" items={stages.map((stage, index) => ({
            label: stage.label, value: amount(stage.value) ?? NaN, color: sequentialColors[index] ?? chartColors.data, formatted: money(stage.value),
          }))} /> : <Notice>Funil financeiro indisponível.</Notice>}
          <p className={styles.description}>As barras mostram totais de cada etapa. O volume contratado pode superar a arrecadação.</p>
        </Panel>
        <Panel title="Comprometimento Orçamentário" subordinate>
          <Gauge label="Comprometimento do orçamento" value={balance.comprometimento_pct} />
          <p className={styles.description}>{money(balance.despesa_contratada)} contratados sobre {money(balance.receita_total)} de receita.</p>
        </Panel>
      </div>
    </div>
  </>;
}

function DonorCharts({ donors }: { donors: Dre["doadores"] }) {
  const top = donors.concentracao_top10_pct;
  const coverage = donors.cobertura_pct;
  const validTop = top != null && top >= 0 && top <= 100;
  const separateUnassigned = validTop && coverage != null && coverage >= top && coverage <= 100;
  const slices = validTop ? [
    { label: "Top 10", value: top, color: chartColors.highlight },
    ...separateUnassigned ? [
      { label: "Demais identificados", value: coverage - top, color: categoryColors[0] },
      { label: "Sem atribuição", value: 100 - coverage, color: chartColors.other },
    ] : [{ label: "Demais receitas", value: 100 - top, color: chartColors.context }],
  ] : [];
  const indicators = [
    { label: "Maior doador (Top 1)", data: donors.valor_maior_doador, formatted: money(donors.valor_maior_doador), note: donors.maior_doador ?? "" },
    { label: "Concentração no Top 10", data: top, formatted: percent(top), note: "Parcela da receita total" },
    { label: "Cobertura da atribuição", data: coverage, formatted: percent(coverage), note: "Parcela com doador identificado" },
    { label: "Total de doadores unificados", data: donors.total_no_recorte, formatted: numberText(donors.total_no_recorte), note: "No recorte selecionado" },
  ].filter(({ data }) => data != null);

  return <>
    {indicators.length > 0 && <Metrics items={indicators.map(({ label, formatted, note }) => ({ label, value: formatted, note }))} />}
    {donors.vinculos_pendentes != null && <p className={styles.description}>{numberText(donors.vinculos_pendentes)} vínculos ainda pendentes de atribuição.</p>}
    <div className={styles.gridTwo}>
      <Panel title={donors.top10 ? "Top 10 Doadores" : "Doadores no recorte"} subordinate>
        <Comparisons label="Valor atribuído por doador" ranked series={[{ label: "Valor atribuído", color: chartColors.data }]}
          rows={donors.ranking.map((row, index) => ({
            id: `${row.rank}-${index}`, label: row.nome, formatted: [money(row.valor_atribuido)], values: [amount(row.valor_atribuido)],
          }))} />
      </Panel>
      <div className={styles.stackedPanels}>
        <Panel title="Índice de Concentração da Receita" subordinate>
          <Donut label="Concentração das receitas atribuídas" center={percent(top)} caption="Top 10" slices={slices} />
        </Panel>
        <Panel title="Ranking Completo" subordinate>
          <details className={styles.details}><summary>Ver detalhamento dos doadores</summary>
            <Table title="Ranking de doadores" headings={["Doador", "Valor atribuído", "Participação na receita", "Receitas vinculadas"]}
              rows={donors.ranking.map((row) => [`${row.rank}. ${row.nome}`, money(row.valor_atribuido), percent(row.pct_receita_total), numberText(row.qt_receitas_vinculadas)])} />
          </details>
        </Panel>
      </div>
    </div>
  </>;
}

function ExecutionCards({ exec }: { exec: Dre["execucao"] }) {
  const balance = exec.saldo_em_aberto ?? exec.saldo_liquido;
  const rate = amount(exec.taxa_execucao_pct);
  const status = rate == null ? "Ritmo indisponível" : rate === 0 ? "Execução não iniciada"
    : rate < 100 ? "Execução parcial" : rate === 100 ? "Execução integral" : "Pagamento acima do contratado";
  return <div className={styles.metricGrid}>
    <FinancialCard title="Total Contratado vs. Total Pago">
      <FinancialIndicator label="Total contratado" value={money(exec.total_contratado)}>Compromissos assumidos.</FinancialIndicator>
      <FinancialIndicator label="Total pago" value={money(exec.total_pago)}>Pagamentos executados.</FinancialIndicator>
    </FinancialCard>
    <FinancialCard title="Taxa de Execução Geral">
      <FinancialIndicator label="Percentual pago sobre o contratado" value={percent(rate)}>{status}</FinancialIndicator>
    </FinancialCard>
    <FinancialCard title="Saldo em Aberto">
      <FinancialIndicator label={exec.saldo_em_aberto != null ? "Passivo remanescente" : "Saldo líquido"} value={money(balance)} />
      {exec.contratado_sem_pagamento != null && <FinancialIndicator label="Contratado sem pagamento" value={money(exec.contratado_sem_pagamento)} />}
      {exec.excesso_pago_conhecido != null && <FinancialIndicator label="Excesso pago conhecido" value={money(exec.excesso_pago_conhecido)} />}
      {exec.defasagem_media_conhecida_dias != null && <FinancialIndicator label="Defasagem média conhecida" value={`${decimalText(exec.defasagem_media_conhecida_dias)} dias`} />}
    </FinancialCard>
  </div>;
}

function comparedAmounts(row: { total_contratado: Decimal; total_pago: Decimal }) {
  return { values: [amount(row.total_contratado), amount(row.total_pago)], formatted: [money(row.total_contratado), money(row.total_pago)] };
}

export async function DrePanel({ endpoint, filters, search }: PanelProps) {
  const options = {
    tipo_doador: value(search, "tipo_doador") === "originario" ? "originario" : "imediato",
    top10: value(search, "top10") === "false" ? "false" : "true",
    situacao_atribuicao: value(search, "situacao_atribuicao").slice(0, 100),
    recorte_execucao: execution.find(({ id }) => id === value(search, "recorte_execucao"))?.id ?? "global",
    grupo_execucao: /^[0-9a-f]{64}$/.test(value(search, "grupo_execucao")) ? value(search, "grupo_execucao") : "",
    comparar_execucao: value(search, "comparar_execucao") === "fornecedor" ? "fornecedor" : "categoria",
    recorte_destino: value(search, "recorte_destino") === "fornecedor" ? "fornecedor" : "categoria",
    fonte: value(search, "fonte").slice(0, 120),
  };
  const state: Filter = { ...filters, ...options };
  const query = new URLSearchParams(Object.entries(options).filter(([, item]) => item));
  const data = await dashboardData<Dre>(`${endpoint}/dre`, query);
  const header = <SectionHeading title="Eficiência Financeira & Custo do Voto" subtitle="Acompanhe a arrecadação, os compromissos e a aplicação dos recursos da campanha." />;
  if (!data) return <>{header}<Notice>Dados financeiros indisponíveis para a candidatura.</Notice></>;

  const { balanco, doadores, execucao, recursos, disponibilidade } = data;
  return <>
    {header}
    <SectionHeading title="Balanço Macro & Liquidez de Caixa" subtitle="Arrecadação, compromissos financeiros e saldo de caixa." id="balanco" compact />
    {disponibilidade.balanco ? <Balance balance={balanco} /> : <Notice>Balanço indisponível para a candidatura.</Notice>}

    <SectionHeading title="Estrutura da Receita" subtitle="Origem e concentração dos recursos da campanha." id="estrutura-receita" compact />
    <Panel title="Filtros da receita" subordinate>
      {disponibilidade.doadores ? <>
        <Filters base={omit(state, "tipo_doador", "top10", "situacao_atribuicao")} label="Filtrar doadores" anchor="estrutura-receita">
          <Select name="tipo_doador" label="Tipo de doador" options={donorTypes} selected={options.tipo_doador} />
          <Select name="top10" label="Top 10 vs. Todos" options={donorCount} selected={options.top10} />
          <Select name="situacao_atribuicao" label="Cobertura e status da atribuição" selected={options.situacao_atribuicao}
            options={[{ id: "", nome: "Todas as situações" }, ...doadores.situacoes_disponiveis.map((id) => ({ id, nome: titleText(id) }))]} />
        </Filters>
        <DonorCharts donors={doadores} />
      </> : <Notice>Ranking de doadores indisponível.</Notice>}
    </Panel>

    <SectionHeading title="Contratado × Pago" subtitle="Compare os compromissos assumidos com os pagamentos executados." id="execucao" compact />
    <Panel title="Execução das despesas" subordinate>
      {disponibilidade.execucao ? <>
        <Filters base={omit(state, "recorte_execucao", "grupo_execucao")} label="Atualizar recorte" anchor="execucao">
          <Select name="recorte_execucao" label="Recorte da análise" options={execution} selected={options.recorte_execucao} />
        </Filters>
        {execucao.grupos.length > 0 && <Filters base={omit(state, "grupo_execucao")} label="Filtrar execução" anchor="execucao">
          <Select name="grupo_execucao" label={options.recorte_execucao === "fornecedor" ? "Fornecedor" : "Categoria de despesa"}
            options={execucao.grupos} selected={execucao.grupo_selecionado ?? ""} />
        </Filters>}
        <ExecutionCards exec={execucao} />
        {execucao.recorte === "global" && <Filters base={omit(state, "comparar_execucao")} label="Atualizar comparação" anchor="execucao">
          <Select name="comparar_execucao" label="Comparar por" options={grouping} selected={execucao.comparacao_recorte} />
        </Filters>}
        <Comparisons label="Comparação de contratado e pago" series={comparisons}
          rows={execucao.comparacao.map((row) => ({ id: row.grupo.id, label: row.grupo.nome, ...comparedAmounts(row) }))} />
        {execucao.comparacao_omitidos > 0 && <p className={styles.description}>{numberText(execucao.comparacao_omitidos)} grupos fora da comparação por dados ausentes ou inválidos.</p>}
        <p className={styles.description}>A diferença entre contratado e pago indica um saldo. A identificação de atrasos exige datas e prazos contratuais.</p>
      </> : <Notice>Execução das despesas indisponível.</Notice>}
    </Panel>

    <SectionHeading title="Da origem ao destino: o caminho dos recursos" subtitle="Cruze as fontes de financiamento com os pagamentos por categoria de despesa ou fornecedor." id="recursos" compact />
    <div className={styles.gridTwo}>
      <Panel title="De onde vem? — Recursos por fonte" subordinate>
        <Comparisons label="Receitas e despesas por fonte" series={[{ label: "Receita total", color: categoryColors[0] }, { label: "Despesa paga", color: categoryColors[1] }]}
          rows={recursos.fontes.map((row) => ({ id: row.id, label: row.nome, values: [amount(row.receita_total), amount(row.despesa_paga)],
            formatted: [money(row.receita_total), money(row.despesa_paga)] }))} />
        {recursos.fontes_omitidas > 0 && <p className={styles.description}>{numberText(recursos.fontes_omitidas)} fontes fora do gráfico por dados ausentes ou inválidos.</p>}
        {recursos.fontes.length > 0 && <details className={styles.details}><summary>Ver detalhamento por fonte</summary>
          <Table title="Fontes da receita" headings={["Fonte", "Receita total", "Receita financeira", "Pago", "Saldo observado", "Utilização"]}
            rows={recursos.fontes.map((row) => [row.nome, money(row.receita_total), money(row.receita_financeira), money(row.despesa_paga),
              money(row.saldo_financeiro_observado), percent(row.taxa_utilizacao_financeira_pct)])} />
        </details>}
      </Panel>
      <Panel title="Para onde vai? — Destinação por fonte" subordinate>
        {disponibilidade.destino ? <>
          <Filters base={omit(state, "recorte_destino", "fonte")} label="Filtrar destinação" anchor="recursos">
            <Select name="fonte" label="Fonte de financiamento" options={[{ id: "", nome: "Todas as fontes" }, ...recursos.fontes_disponiveis]} selected={options.fonte} />
            <Select name="recorte_destino" label="Destinação por" options={grouping} selected={options.recorte_destino} />
          </Filters>
          <Table title="Destino dos recursos" headings={["Destino", "Pago", "Participação"]}
            rows={recursos.destino.map((row) => [row.descricao, money(row.valor_pago), percent(row.pct_total_pago)])} />
        </> : <Notice>Destinação dos recursos indisponível.</Notice>}
      </Panel>
    </div>
  </>;
}
