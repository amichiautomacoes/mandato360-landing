import { assetUrl } from "./assets";
import type { HeroVideo } from "../types/content";

export type HeroPlaybackState = Readonly<{ ready: boolean; paused: boolean; available: boolean }>;
export const INITIAL_VIDEO_STATE: HeroPlaybackState = { ready: false, paused: true, available: true };

type Options = Readonly<{
  element: HTMLVideoElement;
  video: HeroVideo;
  page: Document;
  mobile: MediaQueryList;
  reduced: MediaQueryList;
  publish: (state: HeroPlaybackState) => void;
}>;

export function connectHeroVideo({ element, video, page, mobile, reduced, publish }: Options) {
  let alive = true;
  let userPaused = reduced.matches;
  let state = INITIAL_VIDEO_STATE;
  const update = (patch: Partial<HeroPlaybackState>) => {
    if (!alive) return;
    state = { ...state, ...patch };
    publish(state);
  };
  const source = () => assetUrl(mobile.matches ? video.mobile_path : video.desktop_path);
  const pause = () => update({ paused: element.paused });
  const play = () => {
    if (!alive || page.hidden || userPaused || element.error) return;
    if (!element.getAttribute("src")) element.src = source();
    try { void element.play()?.catch(() => update({ paused: element.paused })); }
    catch { update({ paused: element.paused }); }
  };
  const playing = () => update({ ready: true, paused: false, available: true });
  const error = () => update({ ready: false, paused: true, available: false });
  const changeSource = () => {
    update({ ready: false, paused: element.paused, available: true });
    if (element.getAttribute("src")) element.src = source();
    play();
  };
  const visibility = () => { if (page.hidden) element.pause(); else play(); };
  const motion = () => {
    userPaused = reduced.matches;
    if (userPaused) element.pause(); else play();
    pause();
  };
  element.muted = true;
  element.defaultMuted = true;
  element.addEventListener("playing", playing);
  element.addEventListener("pause", pause);
  element.addEventListener("canplay", play);
  element.addEventListener("error", error);
  page.addEventListener("visibilitychange", visibility);
  mobile.addEventListener("change", changeSource);
  reduced.addEventListener("change", motion);
  if (element.getAttribute("src") && (element.getAttribute("src") !== source() || element.error)) changeSource();
  else play();
  return {
    toggle() {
      if (!alive) return;
      userPaused = !element.paused;
      if (userPaused) element.pause(); else play();
      pause();
    },
    dispose() {
      alive = false;
      element.removeEventListener("playing", playing);
      element.removeEventListener("pause", pause);
      element.removeEventListener("canplay", play);
      element.removeEventListener("error", error);
      page.removeEventListener("visibilitychange", visibility);
      mobile.removeEventListener("change", changeSource);
      reduced.removeEventListener("change", motion);
      element.pause();
    },
  };
}
