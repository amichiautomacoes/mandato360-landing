import type { GallerySlide } from "@/types/content";

type GalleryCaptionProps = Readonly<{
  slides: readonly GallerySlide[];
  mobile?: boolean;
  activeIndex?: number;
  visible?: boolean;
}>;

export function GalleryCaption({ slides, mobile = false, activeIndex = 0, visible = false }: GalleryCaptionProps) {
  const first = slides[activeIndex] ?? slides[0];
  if (!first) return null;

  return (
    <div className="galeria-barra" data-mobile-caption={mobile ? "" : undefined} data-carrossel-legenda={mobile ? undefined : ""} hidden={!visible}>
      <p className="galeria-legenda" data-gallery-caption="">{first.title}</p>
      <p className="galeria-descricao" data-gallery-description="" hidden={!visible || !first.description}>{first.description ?? ""}</p>
    </div>
  );
}
