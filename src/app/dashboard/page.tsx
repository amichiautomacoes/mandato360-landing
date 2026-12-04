import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { Icon } from "@/components/ui/Icon";
import { assetUrl } from "@/lib/assets";
import { content } from "@/lib/content";
import { candidateEndpoint, dashboardConfigured, dashboardData, type Candidate, type CandidateProfile } from "@/lib/dashboard-api";

import { DrePanel, ImpactPanel } from "./campaign-panels";
import { dashboardHref, numberText, sections, value, type Search } from "./dashboard-state";
import { Filters, Notice, Panel, Select } from "./dashboard-ui";
import { DnaPanel, ElectoralPanel, ExpansionPanel } from "./electoral-panels";
import styles from "./dashboard.module.css";

export const metadata: Metadata = {
  title: "Dashboard eleitoral",
  description: "Votação, perfil do eleitorado, finanças de campanha e impacto político em Minas Gerais.",
};

export const dynamic = "force-dynamic";

const panels = { raiox: ElectoralPanel, dna: DnaPanel, expansao: ExpansionPanel, impacto: ImpactPanel, dre: DrePanel };

const moduleDescriptions = {
  raiox: "Votação por município, mesorregião e bairro em Minas Gerais.",
  dna: "Perfil demográfico e distribuição da base eleitoral.",
  expansao: "Potencial demográfico por município e recortes intramunicipais.",
  impacto: "Força política local e atuação parlamentar nos municípios.",
  dre: "Receitas, doadores e execução das despesas da campanha.",
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const section = sections.find(({ id }) => id === value(search, "modulo")) ?? sections[0];
  const configured = dashboardConfigured();
  const candidates = configured ? await dashboardData<Candidate[]>("candidatos") : null;
  const candidate = candidates?.find(({ id }) => id === value(search, "candidato")) ?? candidates?.[0];
  const endpoint = candidate ? candidateEndpoint(candidate.id, candidate.ano_referencia) : "";
  const filters = { modulo: section.id, candidato: candidate?.id ?? "" };
  const municipality = value(search, "municipio");
  const city = /^\d{7}$/.test(municipality) ? municipality : "";
  const ActivePanel = panels[section.id];

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Controles do dashboard">
        <Link href="/" className={styles.brand} aria-label="Mandato 360, página inicial">
          <Image src={assetUrl(content.brand.logo.path)} alt="MANDATO 360" width={content.brand.logo.width} height={content.brand.logo.height} sizes="145px" />
        </Link>
        {candidate && candidates && (
          <div className={styles.candidatePicker}>
            <Filters key={`${section.id}-${candidate.id}`} base={{ modulo: section.id }} label="Ver candidatura">
              <Select name="candidato" label="Candidato" selected={candidate.id} options={candidates} />
            </Filters>
          </div>
        )}
        <nav className={styles.navigation} aria-label="Módulos do dashboard">
          {sections.map((item) => (
            <Link key={item.id} href={dashboardHref({ ...filters, modulo: item.id })} prefetch={false}
              aria-current={item.id === section.id ? "page" : undefined}>
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <Link href="/" className={styles.back}><Icon name="arrow-left" size={17} /> Voltar ao site</Link>
      </aside>
      <main className={styles.workspace} id="main-content" tabIndex={-1}>
        <header className={styles.heading}>
          <div>
            <p className={styles.kicker}>Minas Gerais</p>
            <h1>{section.label}</h1>
            <p className={styles.description}>{moduleDescriptions[section.id]}</p>
          </div>
          <Link href="/" className={styles.mobileBack}><Icon name="arrow-left" size={16} /> Site</Link>
        </header>
        {candidate ? (
          <>
            <Suspense key={endpoint} fallback={<Notice>Carregando candidatura…</Notice>}>
              <CandidateHeading candidate={candidate} endpoint={endpoint} />
            </Suspense>
            <Suspense key={JSON.stringify(search)} fallback={<Notice>Carregando indicadores…</Notice>}>
              <ActivePanel endpoint={endpoint} filters={filters} search={search} city={city} />
            </Suspense>
          </>
        ) : (
          <Panel title="Candidaturas">
            <Notice>{!configured ? "O catálogo de candidaturas está temporariamente indisponível." : candidates
              ? "Nenhuma candidatura publicada para consulta." : "Não foi possível carregar o catálogo de candidaturas."}</Notice>
            {configured && !candidates && <a className={styles.button} href={dashboardHref(filters)}>Tentar novamente</a>}
          </Panel>
        )}
      </main>
    </div>
  );
}

async function CandidateHeading({ candidate, endpoint }: { candidate: Candidate; endpoint: string }) {
  const profile = await dashboardData<CandidateProfile>(endpoint);
  const photo = `/dashboard/foto/${encodeURIComponent(candidate.id)}/${candidate.ano_referencia}`;

  return (
    <section className={styles.profile} aria-label="Candidatura selecionada">
      {profile?.foto_disponivel ? <Image src={photo} width={64} height={64} alt="" unoptimized className={styles.photo} />
        : <span className={styles.initials} aria-hidden="true">{candidate.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((name) => name[0]).join("")}</span>}
      <div className={styles.candidateName}>
        <h2>{candidate.nome}</h2>
        <p>{[candidate.cargo, profile?.partido, candidate.ano_referencia].filter(Boolean).join(" · ")}</p>
      </div>
      {profile?.total_votos != null && <p className={styles.profileVotes}><strong>{numberText(profile.total_votos)}</strong> votos</p>}
    </section>
  );
}
