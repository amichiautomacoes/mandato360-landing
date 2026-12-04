import Image from "next/image";

import { assetUrl } from "@/lib/assets";
import type { LandingContent } from "@/types/content";

type BrandLogoProps = Readonly<{
  brand: LandingContent["brand"];
  lazy?: boolean;
}>;

export function BrandLogo({ brand, lazy = false }: BrandLogoProps) {
  return (
    <a className="marca marca-com-logo" href="#section-hero">
      <Image src={assetUrl(brand.logo.path)} alt={brand.name} width={brand.logo.width} height={brand.logo.height} sizes="(max-width: 820px) 184px, 224px" className="marca-logo" loading={lazy ? "lazy" : "eager"} />
    </a>
  );
}
