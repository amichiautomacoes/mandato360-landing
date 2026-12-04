import { Icon } from "@/components/ui/Icon";
import type { LandingContent } from "@/types/content";

import { ModuleCard } from "./ModuleCard";

type SolutionSectionProps = Readonly<{ solution: LandingContent["solution"] }>;

export function SolutionSection({ solution }: SolutionSectionProps) {
  return (
    <section id="section-solution" className="secao secao-solucao secao-fundo" aria-labelledby="solution-title">
      <div className="conteiner">
        <header className="secao-cabecalho solucao-cabecalho">
          <h2 id="solution-title">{solution.title}</h2>
          <p className="secao-descricao">{solution.description}</p>
        </header>
        <nav className="indice-modulos" aria-label={solution.navigation_label}>
          {solution.modules.map((module) => <a key={module.id} href={`#module-${module.id}`}><Icon name={module.id} size={22} /><span>{module.label}</span><Icon name="arrow-down" size={16} /></a>)}
        </nav>
        <div className="grade-modulos grade-modulos-com-destaque">
          {solution.modules.map((module) => <ModuleCard key={module.id} module={module} />)}
        </div>
      </div>
    </section>
  );
}
