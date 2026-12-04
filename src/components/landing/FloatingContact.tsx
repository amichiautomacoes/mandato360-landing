import Image from "next/image";

import { assetUrl } from "@/lib/assets";
import type { LandingContent } from "@/types/content";

type FloatingContactProps = Readonly<{ contact: LandingContent["contact_button"] }>;

export function FloatingContact({ contact }: FloatingContactProps) {
  return (
    <a className="contato-flutuante" href={contact.url} target="_blank" rel="noopener noreferrer" aria-label={`${contact.label} \u2014 ${contact.channel}`} title={contact.channel}>
      <Image src={assetUrl(contact.floating_icon.path)} alt="" width={56} height={56} sizes="56px" loading="eager" />
    </a>
  );
}
