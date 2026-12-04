import type { Metadata } from "next";
import type { ReactNode } from "react";

import { content } from "@/lib/content";

import "../../design_system_mandato360/tokens.css";
import "@/styles/fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: content.meta.title,
    template: `%s | ${content.brand.name}`,
  },
  description: content.meta.description,
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang={content.meta.language}>
      <body>
        <a className="atalho-conteudo" href="#main-content">
          {content.accessibility.skip_link}
        </a>
        {children}
      </body>
    </html>
  );
}
