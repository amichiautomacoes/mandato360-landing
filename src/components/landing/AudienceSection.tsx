import { Icon } from "@/components/ui/Icon";
import type { LandingContent } from "@/types/content";

type AudienceSectionProps = Readonly<{ audience: LandingContent["audience"] }>;

export function AudienceSection({ audience }: AudienceSectionProps) {
  return (
    <section id="section-audience" className="secao secao-publico secao-fundo" aria-labelledby="audience-title">
      <div className="conteiner">
        <header className="secao-cabecalho"><h2 id="audience-title">{audience.title}</h2></header>
        <div className="grade-publico">
          {audience.groups.map((group, index) => (
            <article key={group.class} className={`card-publico ${group.class}`} aria-labelledby={`publico-titulo-${index + 1}`}>
              <h3 id={`publico-titulo-${index + 1}`} className="publico-tag">
                <Icon name={index === 0 ? "check" : "close"} size={20} />
                <span>{group.label}</span>
              </h3>
              <ul>{group.points.map((point) => <li key={point}>{point}</li>)}</ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
