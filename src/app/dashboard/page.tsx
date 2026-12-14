import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Icon } from "@/components/ui/Icon";
import { assetUrl } from "@/lib/assets";
import { content } from "@/lib/content";
import { candidateEndpoint, dashboardConfigured, dashboardData, type Candidate, type CandidateProfile } from "@/lib/dashboard-api";

import { DrePanel } from "./dre-panel";
import { ImpactPanel } from "./impact-panel";
import { cityCode, dashboardHref, numberText, sections, selectedOffice, value, type Search } from "./dashboard-state";
import { CandidatePicker, DashboardControls } from "./dashboard-controls";
import { Notice, Panel } from "./dashboard-ui";
import { ElectoralPanel } from "./electoral-panels";
import { DnaPanel } from "./dna-panels";
import styles from "./dashboard.module.css";

export const metadata: Metadata = {
  title: "Dashboard eleitoral",
  description: "Votação, perfil do eleitorado, finanças de campanha e impacto político em Minas Gerais.",
};

export const dynamic = "force-dynamic";

const panels = { raiox: ElectoralPanel, dna: DnaPanel, impacto: ImpactPanel, dre: DrePanel };

const moduleDescriptions = {
  raiox: "Análises descritivas geográficas e do perfil do eleitor na última eleição.",
  dna: "Quem é, onde está e como se comporta o eleitor determinante da candidatura.",
  impacto: "Força da política local e atuação parlamentar nos municípios da sua votação.",
  dre: "Análise da arrecadação, dos compromissos e da aplicação dos recursos da campanha.",
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const office = selectedOffice(search);
  const candidateId = value(search, "candidato");
  if (value(search, "modulo") === "expansao") {
    redirect(`${dashboardHref({ modulo: "dna", cargo: office, candidato: candidateId, perfil: value(search, "perfil"), exp_municipio: cityCode(value(search, "municipio")) })}#expansao`);
  }
  const section = sections.find(({ id }) => id === value(search, "modulo")) ?? sections[0];
  const configured = dashboardConfigured();
  const candidates = configured ? await dashboardData<Candidate[]>("candidatos", new URLSearchParams({ cargo: office })) : null;
  const candidate = candidates?.find(({ id }) => id === candidateId) ?? candidates?.[0];
  const endpoint = candidate ? candidateEndpoint(candidate.id, candidate.ano_referencia) : "";
  const filters = { modulo: section.id, cargo: office, candidato: candidate?.id ?? "" };
  const city = cityCode(value(search, "municipio"));
  const ActivePanel = panels[section.id];
  const title = section.id === "raiox" && candidate ? `${section.label} ${candidate.ano_referencia}` : section.label;

  return (
    <div className={styles.shell} data-module={section.id}>
      <aside className={styles.sidebar} aria-label="Controles do dashboard">
        <Link href="/" className={styles.brand} aria-label="Mandato 360, página inicial">
          <Image src={assetUrl(content.brand.logo.path)} alt="MANDATO 360" width={content.brand.logo.width} height={content.brand.logo.height} sizes="145px" />
        </Link>
        <DashboardControls>
          <CandidatePicker key={`${section.id}-${office}-${candidate?.id}`} module={section.id}
            office={office} candidates={candidates ?? []} selected={candidate?.id ?? ""} />
          <nav className={styles.navigation} aria-label="Módulos do dashboard">
            {sections.map((item) => (
              <Link key={item.id} href={dashboardHref({ ...filters, modulo: item.id })} prefetch={false}
                aria-current={item.id === section.id ? "page" : undefined}>
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>
        </DashboardControls>
        <Link href="/" className={styles.back}><Icon name="arrow-left" size={17} /> Voltar ao site</Link>
      </aside>
      <main className={styles.workspace} id="main-content" tabIndex={-1}>
        <header className={styles.cover}>
          <div className={styles.heading}>
            <div>
              <h1>{title}</h1>
              <p className={styles.description}>{moduleDescriptions[section.id]}</p>
            </div>
            <Link href="/" className={styles.mobileBack}><Icon name="arrow-left" size={16} /> Site</Link>
          </div>
          {candidate && <Suspense key={endpoint} fallback={<Notice>Carregando candidatura…</Notice>}>
            <CandidateHeading candidate={candidate} endpoint={endpoint} />
          </Suspense>}
        </header>
        {candidate ? (
          <Suspense key={JSON.stringify(search)} fallback={<Notice>Carregando indicadores…</Notice>}>
            <ActivePanel endpoint={endpoint} filters={filters} search={search} city={city} />
          </Suspense>
        ) : (
          <Panel title="Candidaturas">
            <Notice>{!configured ? "O catálogo de candidaturas está temporariamente indisponível." : candidates
              ? "Nenhuma candidatura publicada para este cargo." : "Não foi possível carregar o catálogo de candidaturas."}</Notice>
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
      {profile?.foto_disponivel ? <Image src={photo} width={105} height={132} alt="" unoptimized className={styles.photo} />
        : <span className={styles.initials} aria-hidden="true">{candidate.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((name) => name[0]).join("")}</span>}
      <dl className={styles.candidateName}>
        <div><dt>Nome</dt><dd>{candidate.nome}</dd></div>
        <div><dt>Cargo</dt><dd>{candidate.cargo}</dd></div>
        <div><dt>Partido</dt><dd>{profile?.partido ?? "Indisponível"}</dd></div>
        <div><dt>Total de votos</dt><dd>{profile?.total_votos == null ? "Indisponível" : numberText(profile.total_votos)}</dd></div>
      </dl>
    </section>
  );
}
