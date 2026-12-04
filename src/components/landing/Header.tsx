"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { BrandLogo } from "@/components/ui/BrandLogo";
import { ContactLink } from "@/components/ui/ContactLink";
import { Icon } from "@/components/ui/Icon";
import type { LandingContent } from "@/types/content";
import { useClientReady, useMediaQuery } from "@/hooks/useMediaQuery";

type HeaderProps = Readonly<{
  brand: LandingContent["brand"];
  navigation: LandingContent["navigation"];
  accessibility: LandingContent["accessibility"];
  contact: LandingContent["contact_button"];
}>;

export function Header({ brand, navigation, accessibility, contact }: HeaderProps) {
  const ready = useClientReady();
  const mobile = useMediaQuery("(max-width: 820px)");
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const previous = root.style.getPropertyValue("--altura-cabecalho");
    const measure = () => root.style.setProperty("--altura-cabecalho", `${Math.ceil(header.getBoundingClientRect().height)}px`);
    const breakpoint = window.matchMedia("(max-width: 820px)");
    const close = () => setOpen(false);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(header);
    window.addEventListener("resize", measure);
    breakpoint.addEventListener("change", close);
    measure();
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      breakpoint.removeEventListener("change", close);
      if (previous) root.style.setProperty("--altura-cabecalho", previous);
      else root.style.removeProperty("--altura-cabecalho");
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <header ref={headerRef} id="site-header" className={`cabecalho${ready ? " menu-interativo" : ""}`} onClick={(event) => {
      if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
    }}>
      <div className="conteiner cabecalho-conteudo">
        <BrandLogo brand={brand} />
        <button ref={buttonRef} className="menu-botao" type="button" aria-controls="main-navigation" aria-expanded={open} aria-label={open ? accessibility.close_menu : accessibility.open_menu} data-label-abrir={accessibility.open_menu} data-label-fechar={accessibility.close_menu} hidden={!ready || !mobile} onClick={() => setOpen((value) => !value)}>
          <Icon name="menu" size={24} strokeWidth={2} className="menu-icone-abrir" />
          <Icon name="close" size={24} strokeWidth={2} className="menu-icone-fechar" />
          <span>{accessibility.menu_toggle}</span>
        </button>
        <nav id="main-navigation" className="navegacao" aria-label={accessibility.main_navigation} hidden={ready && mobile && !open}>
          {navigation.map((link) => <a key={link.target} href={`#${link.target}`}>{link.label}</a>)}
          <Link href="/dashboard" prefetch={false}>Dashboard</Link>
          <ContactLink contact={contact} label={contact.label} className="botao botao-contato botao-pequeno" iconSize={18} />
        </nav>
      </div>
    </header>
  );
}
