import { Icon } from "@/components/ui/Icon";
import type { SolutionModule } from "@/types/content";

import { DesktopCarousel } from "./DesktopCarousel";
import { MobileCarousel } from "./MobileCarousel";

type ModuleCardProps = Readonly<{ module: SolutionModule }>;

export function ModuleCard({ module }: ModuleCardProps) {
  return (
    <article id={`module-${module.id}`} className="card-modulo card-modulo-destaque" aria-labelledby={`module-title-${module.id}`}>
      <div className="modulo-conteudo">
        <div className="modulo-introducao">
          <div className="modulo-cabecalho">
            <h3 id={`module-title-${module.id}`} className="modulo-nome"><Icon name={module.id} size={28} /><span>{module.label}</span></h3>
            <p className="modulo-pergunta">{module.title}</p>
          </div>
        </div>
        <DesktopCarousel gallery={module.gallery} moduleId={module.id} />
        <MobileCarousel gallery={module.gallery} moduleId={module.id} />
      </div>
    </article>
  );
}
