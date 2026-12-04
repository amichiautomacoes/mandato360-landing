import type { ReactNode } from "react";

import type { LandingContent } from "@/types/content";

import { Icon } from "./Icon";

type ContactLinkProps = Readonly<{
  contact: LandingContent["contact_button"];
  label: string;
  className?: string;
  iconSize?: number;
  children?: ReactNode;
}>;

export function ContactLink({ contact, label, className = "botao botao-contato", iconSize = 20, children }: ContactLinkProps) {
  return (
    <a className={className} href={contact.url} target="_blank" rel="noopener noreferrer" aria-label={`${label} \u2014 ${contact.channel}`}>
      {children ?? label}{" "}<Icon name="external" size={iconSize} />
    </a>
  );
}
