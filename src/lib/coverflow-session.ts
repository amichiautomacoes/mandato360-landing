import { COVERFLOW_TIMING, mirrorFrames, slideFrames } from "./coverflow";
import { relativeIndex, wrapIndex } from "./gallery-navigation";

export type CoverflowState = Readonly<{
  active: number;
  previous: number;
  direction: number;
  enabled: boolean;
  busy: boolean;
  animating: boolean;
  width: number;
}>;

export const INITIAL_COVERFLOW_STATE: CoverflowState = { active: 0, previous: 0, direction: 0, enabled: false, busy: false, animating: false, width: 0 };

type Elements = Readonly<{
  track: HTMLDivElement;
  figures: ReadonlyMap<number, HTMLElement>;
  masks: ReadonlyMap<number, HTMLElement>;
  mirrors: ReadonlyMap<number, HTMLElement>;
  mirrorMasks: ReadonlyMap<number, HTMLElement>;
}>;
type Options = Readonly<{
  total: number;
  elements: Elements;
  reducedMotion: () => boolean;
  publish: (patch: Partial<CoverflowState>) => void;
}>;

/** Coordena a API nativa de animacao; estrutura, estilos finais e ARIA pertencem ao React. */
export class CoverflowSession {
  private alive = true;
  private active = 0;
  private busy = false;
  private width = 0;
  private pending: { index: number; direction: number } | null = null;
  private animations: Animation[] = [];

  constructor(private readonly options: Options) {}

  base() { return this.pending?.index ?? this.active; }
  isBusy() { return this.busy; }
  advance(step: number) { this.navigate(this.base() + step, step); }
  navigate(index: number, direction = 0) { void this.run(index, direction); }

  resize() {
    if (!this.alive) return;
    this.width = this.options.elements.track.clientWidth;
    if (this.busy) this.finish();
    this.options.publish({ width: this.width, enabled: this.options.total > 1 && this.width > 0 && typeof this.options.elements.track.animate === "function" });
  }

  finish() {
    this.animations.forEach((animation) => {
      try { animation.finish(); } catch { animation.cancel(); }
    });
  }

  dispose() {
    this.alive = false;
    this.pending = null;
    this.animations.forEach((animation) => animation.cancel());
    this.animations = [];
  }

  private start(element: HTMLElement | undefined, frames: Keyframe[]) {
    if (!element) return;
    const animation = element.animate(frames, COVERFLOW_TIMING);
    void animation.finished.catch(() => {});
    this.animations.push(animation);
  }

  private async run(destination: number, preferredDirection: number) {
    if (!this.alive || this.options.total < 2) return;
    const { total, elements } = this.options;
    const next = wrapIndex(destination, total);
    if (this.busy) { this.pending = { index: next, direction: preferredDirection }; return; }
    if (next === this.active) return;
    const previous = this.active;
    this.active = next;
    this.busy = true;
    this.options.publish({ busy: true });
    const image = elements.figures.get(next)?.querySelector("img");
    if (image && typeof image.decode === "function") await image.decode().catch(() => {});
    if (!this.alive) return;
    const direction = total === 2 && preferredDirection ? Math.sign(preferredDirection) : Math.sign(relativeIndex(next, previous, total));
    const animate = !this.options.reducedMotion() && this.width > 0 && typeof elements.track.animate === "function";
    this.options.publish({ active: next, previous, direction, animating: animate });
    if (animate) {
      try {
        for (let index = 0; index < total; index++) {
          const frames = slideFrames(index, previous, next, total, this.width, direction);
          this.start(elements.figures.get(index), frames.position);
          this.start(elements.masks.get(index), frames.mask);
        }
        if (total === 2) for (let index = 0; index < total; index++) {
          const frames = mirrorFrames(index, next, this.width, direction);
          this.start(elements.mirrors.get(index), frames.position);
          this.start(elements.mirrorMasks.get(index), frames.mask);
        }
      } catch {
        this.animations.forEach((animation) => animation.cancel());
      }
      await Promise.allSettled(this.animations.map((animation) => animation.finished));
    }
    if (!this.alive) return;
    this.animations.forEach((animation) => animation.cancel());
    this.animations = [];
    this.busy = false;
    this.options.publish({ busy: false, animating: false });
    if (this.pending) {
      const queued = this.pending;
      this.pending = null;
      void this.run(queued.index, queued.direction);
    }
  }
}
