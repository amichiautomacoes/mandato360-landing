import type { ImageAsset } from "../types/content";

/** Os caminhos do JSON sao relativos a public/, preservando o formato original. */
export function assetUrl(path: string): `/${string}` {
  return `/${path.replace(/^\/+/, "")}`;
}

/** Mantem as variantes WebP existentes, sem uma segunda etapa de compressao. */
export function imageSrcSet(image: ImageAsset): string | undefined {
  return image.sources
    ?.map((source) => `${assetUrl(source.path)} ${source.width}w`)
    .join(", ");
}
