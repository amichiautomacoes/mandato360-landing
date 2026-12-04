"use client";

import { ContactLink } from "@/components/ui/ContactLink";
import { Icon } from "@/components/ui/Icon";
import { ResponsiveImage } from "@/components/ui/ResponsiveImage";
import type { LandingContent } from "@/types/content";
import { useHeroVideo } from "@/hooks/useHeroVideo";
import { useImageReveal } from "@/hooks/useImageReveal";

import { HeroVideo, HeroVideoControl } from "./HeroVideo";

type HeroProps = Readonly<{
  hero: LandingContent["hero"];
  contact: LandingContent["contact_button"];
}>;

export function Hero({ hero, contact }: HeroProps) {
  const playback = useHeroVideo(hero.video);
  const imageRef = useImageReveal(!hero.video);
  return (
    <section id="section-hero" className={`secao secao-hero${hero.video ? " hero-com-video" : ""}${playback.ready ? " video-pronto" : ""}`} aria-labelledby="hero-title">
      {hero.video && <HeroVideo video={hero.video} videoRef={playback.videoRef} />}
      <div className="conteiner hero-grade">
        <div className="hero-conteudo">
          <p className="hero-identificacao">{hero.eyebrow}</p>
          <h1 id="hero-title" className="hero-titulo">{hero.title}</h1>
          <p className="secao-descricao">{hero.description}</p>
          <div className="grupo-botoes">
            <div className="hero-acao-principal"><ContactLink contact={contact} label={hero.primary_button} /></div>
            <a className="botao botao-texto" href="#section-solution">{hero.secondary_button}{" "}<Icon name="arrow-down" size={18} /></a>
          </div>
          <p className="contato-contexto">{hero.supporting_text}</p>
        </div>
        {!hero.video && <figure ref={imageRef} className="hero-imagem"><ResponsiveImage image={hero.image} sizes="(max-width: 820px) calc(100vw - 2rem), (max-width: 1200px) calc(50vw - 3rem), 552px" eager /></figure>}
      </div>
      <div className="hero-legenda conteiner">{hero.video && <HeroVideoControl video={hero.video} paused={playback.paused} available={playback.available} onToggle={playback.toggle} />}</div>
    </section>
  );
}
