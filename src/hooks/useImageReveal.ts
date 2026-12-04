"use client";

import { useEffect, useRef } from "react";

export function useImageReveal(enabled: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof IntersectionObserver !== "function" || typeof element.animate !== "function") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    let disposed = false;
    let animation: Animation | undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const image = element.querySelector("img");
      const reveal = async () => {
        if (image && typeof image.decode === "function") await image.decode().catch(() => {});
        if (disposed || reduced.matches) return;
        animation = element.animate([{ opacity: 0, transform: "translateY(20px)" }, { opacity: 1, transform: "none" }], { duration: 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      };
      void reveal();
    }, { threshold: 0.12, rootMargin: "0px 0px -24px 0px" });
    const finish = () => { if (reduced.matches) animation?.finish(); };
    observer.observe(element);
    reduced.addEventListener("change", finish);
    return () => {
      disposed = true;
      observer.disconnect();
      animation?.cancel();
      reduced.removeEventListener("change", finish);
    };
  }, [enabled]);
  return ref;
}
