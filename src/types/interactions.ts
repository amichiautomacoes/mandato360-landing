import type { GallerySlide } from "./content";

export type LightboxSelection = Readonly<{
  slide: GallerySlide;
  trigger: HTMLElement;
  token: number;
}>;
