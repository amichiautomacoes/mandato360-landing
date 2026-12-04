import type { GallerySlide } from "@/types/content";

export function wrapIndex(index: number, total: number) {
  return total > 0 ? ((index % total) + total) % total : 0;
}

export function relativeIndex(index: number, center: number, total: number) {
  const distance = wrapIndex(index - center, total);
  return distance > total / 2 ? distance - total : distance;
}

export function keyDestination(key: string, base: number, total: number): number | null {
  if (!total) return null;
  switch (key) {
    case "ArrowLeft": return base - 1;
    case "ArrowRight": return base + 1;
    case "Home": return 0;
    case "End": return total - 1;
    default: return null;
  }
}

export function isHorizontalGesture(dx: number, dy: number, threshold = 35) {
  return Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.4;
}

export function slideAnnouncement(slide: GallerySlide | undefined, index: number, total: number, of: string) {
  if (!slide) return "";
  return `${index + 1} ${of} ${total}: ${slide.title}${slide.description ? `. ${slide.description}` : ""}`;
}

type ClickModifiers = Pick<MouseEvent, "button" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "defaultPrevented">;

export function isPlainClick(event: ClickModifiers) {
  return !event.defaultPrevented && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}
