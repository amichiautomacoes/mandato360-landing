import type { ReactNode } from "react";

const shapes: Readonly<Record<string, ReactNode>> = {
  raiox: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  dna: <path d="M7 3c0 8 10 10 10 18M17 3c0 8-10 10-10 18M7.5 5h9M9.5 9h5M9.5 15h5M7.5 19h9" />,
  dre: <path d="M4 3v17h17M8 15v-4M13 15V6M18 15V9" />,
  impacto: <path d="m3 8 9-5 9 5H3ZM5 11v7M10 11v7M14 11v7M19 11v7M3 21h18" />,
  "shield-check": <><path d="m12 3 7 3v6c0 4.2-3 7.5-7 9-4-1.5-7-4.8-7-9V6l7-3Z" /><path d="m9 12 2 2 4-5" /></>,
  "trending-up": <path d="m3 17 6-6 4 4 8-10M15 5h6v6" />,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  "arrow-right": <path d="M4 12h16m-6-6 6 6-6 6" />,
  "arrow-left": <path d="M20 12H4m6-6-6 6 6 6" />,
  "arrow-down": <path d="M12 4v16m-6-6 6 6 6-6" />,
  "chevron-left": <path d="m15 6-6 6 6 6" />,
  "chevron-right": <path d="m9 6 6 6-6 6" />,
  external: <path d="M6 18 18 6M6 6h12v12" />,
  "zoom-in": <><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5M7 10h6m-3-3v6" /></>,
  whatsapp: <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.3-4.8a8.5 8.5 0 1 1 16.2-4Z" /><path d="m8.2 7.1.8 1.8c.1.3.1.5-.1.7l-.6.7a7.1 7.1 0 0 0 3.4 3.4l.7-.6c.2-.2.4-.2.7-.1l1.8.8c.3.1.4.3.3.6-.2 1-1.1 1.6-2.1 1.5-3.6-.4-6.4-3.2-6.8-6.8-.1-1 .5-1.9 1.5-2.1.2-.1.4 0 .4.1Z" /></>,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  minus: <path d="M6 12h12" />,
  plus: <path d="M6 12h12M12 6v12" />,
};

type IconProps = Readonly<{
  name: string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}>;

export function Icon({ name, size = 24, className = "", strokeWidth = 1.7 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {shapes[name] ?? null}
    </svg>
  );
}
