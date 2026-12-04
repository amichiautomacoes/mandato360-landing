import type { RefObject } from "react";

import { Icon } from "@/components/ui/Icon";
import { ResponsiveImage } from "@/components/ui/ResponsiveImage";
import { assetUrl } from "@/lib/assets";
import type { HeroVideo as HeroVideoContent } from "@/types/content";

type HeroVideoProps = Readonly<{ video: HeroVideoContent; videoRef: RefObject<HTMLVideoElement | null> }>;

export function HeroVideo({ video, videoRef }: HeroVideoProps) {
  return (
    <div className="hero-video-fundo" aria-hidden="true">
      <ResponsiveImage image={video.poster} desktopImage={video.desktop_poster} sizes="100vw" eager />
      <video ref={videoRef} id="hero-video" className="hero-video" width={video.width} height={video.height} muted loop playsInline preload="none" data-src-mobile={assetUrl(video.mobile_path)} data-src-desktop={assetUrl(video.desktop_path)} />
    </div>
  );
}

type HeroVideoControlProps = Readonly<{ video: HeroVideoContent; paused: boolean; available: boolean; onToggle: () => void }>;

export function HeroVideoControl({ video, paused, available, onToggle }: HeroVideoControlProps) {
  return (
    <button className="hero-video-controle" type="button" aria-controls="hero-video" aria-label={paused ? video.play : video.pause} data-video-controle="" data-label-pausar={video.pause} data-label-reproduzir={video.play} hidden={!available} onClick={onToggle}>
      <span data-video-pausa="" hidden={paused}><Icon name="pause" size={18} /></span>
      <span data-video-reproduzir="" hidden={!paused}><Icon name="play" size={18} /></span>
    </button>
  );
}
