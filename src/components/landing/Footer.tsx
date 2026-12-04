import { BrandLogo } from "@/components/ui/BrandLogo";
import type { LandingContent } from "@/types/content";

type FooterProps = Readonly<{
  brand: LandingContent["brand"];
  footer: LandingContent["footer"];
  navigationLabel: string;
}>;

export function Footer({ brand, footer, navigationLabel }: FooterProps) {
  return (
    <footer id="section-footer" className="rodape secao-rodape">
      <div className="conteiner rodape-conteudo">
        <div><BrandLogo brand={brand} lazy /><p>{footer.description}<br />{footer.pillars}</p></div>
        <nav aria-label={navigationLabel}>{footer.links.map((link) => <a key={link.target} href={`#${link.target}`}>{link.label}</a>)}</nav>
      </div>
      <p className="conteiner direitos-autorais">{footer.copyright}</p>
    </footer>
  );
}
