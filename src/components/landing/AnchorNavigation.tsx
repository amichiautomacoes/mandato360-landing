"use client";

import { useEffect } from "react";

import { isPlainClick } from "@/lib/gallery-navigation";

/** Preserva a navegacao nativa, inclusive hash, historico e foco. */
export function AnchorNavigation() {
  useEffect(() => {
    const previous = new Map<HTMLElement, string>();
    const onClick = (event: MouseEvent) => {
      if (!isPlainClick(event) || !(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor?.hash) return;
      const target = document.getElementById(anchor.hash.slice(1));
      if (!target) return;
      if (!previous.has(target)) previous.set(target, target.style.scrollMarginTop);
      const header = document.getElementById("site-header");
      target.style.scrollMarginTop = `${(header?.offsetHeight ?? 0) + 24}px`;
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      previous.forEach((value, element) => { element.style.scrollMarginTop = value; });
    };
  }, []);
  return null;
}
