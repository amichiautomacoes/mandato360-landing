import { ContactLink } from "@/components/ui/ContactLink";
import { Icon } from "@/components/ui/Icon";
import type { LandingContent } from "@/types/content";

type FinalCTAProps = Readonly<{
  cta: LandingContent["cta"];
  contact: LandingContent["contact_button"];
}>;

export function FinalCTA({ cta, contact }: FinalCTAProps) {
  return (
    <section id="section-cta" className="secao secao-chamada secao-fundo" aria-labelledby="cta-title">
      <div className="conteiner chamada-conteudo">
        <div className="chamada-textos"><h2 id="cta-title">{cta.title}</h2><p className="secao-descricao">{cta.description}</p></div>
        <ul className="chamada-beneficios" aria-label={cta.benefits_label} role="list">
          {cta.benefits.map((benefit) => (
            <li key={benefit.title} className="chamada-beneficio">
              <Icon name={benefit.icon} size={26} />
              <div><h3>{benefit.title}</h3><p>{benefit.description}</p></div>
            </li>
          ))}
        </ul>
        <div className="chamada-acao">
          <ContactLink contact={contact} label={cta.button_label} iconSize={18}><span>{cta.button_label}</span></ContactLink>
          <p className="chamada-apoio">{cta.supporting_text}</p>
          <p className="contato-contexto">{contact.channel}</p>
        </div>
      </div>
    </section>
  );
}
