/** Contrato tipado do conteudo da landing page. */
export type ImageSource = Readonly<{
  path: string;
  width: number;
}>;

export type ImageAsset = Readonly<{
  path: string;
  width: number;
  height: number;
  alt?: string;
  quality?: number;
  sources?: readonly ImageSource[];
}>;

export type DescriptiveImageAsset = ImageAsset & Readonly<{ alt: string }>;

export type NavigationItem = Readonly<{
  label: string;
  target: string;
}>;

export type TextCard = Readonly<{
  title: string;
  description: string;
}>;

export type GallerySlide = Readonly<{
  title: string;
  description?: string;
  image: DescriptiveImageAsset;
}>;

export type ModuleGallery = Readonly<{
  label: string;
  expand: string;
  role: string;
  slide_role: string;
  previous: string;
  next: string;
  go_to: string;
  of: string;
  slides: readonly GallerySlide[];
  mobile: Readonly<{ slides: readonly GallerySlide[] }>;
}>;

export type SolutionModule = Readonly<{
  id: string;
  icon: string;
  label: string;
  title: string;
  mobile_description: string;
  gallery: ModuleGallery;
  points: readonly string[];
}>;

export type HeroVideo = Readonly<{
  pause: string;
  play: string;
  mobile_path: string;
  desktop_path: string;
  width: number;
  height: number;
  label: string;
  desktop_poster: DescriptiveImageAsset;
  poster: DescriptiveImageAsset;
}>;

export type LandingContent = Readonly<{
  meta: Readonly<{
    language: string;
    title: string;
    description: string;
  }>;
  brand: Readonly<{
    name: string;
    logo: ImageAsset;
  }>;
  section_background: ImageAsset;
  accessibility: Readonly<{
    skip_link: string;
    menu_toggle: string;
    open_menu: string;
    close_menu: string;
    main_navigation: string;
    footer_navigation: string;
  }>;
  lightbox: Readonly<{
    label: string;
    zoom_controls: string;
    zoom_in: string;
    zoom_out: string;
    fit: string;
    close: string;
    loading: string;
    error: string;
    help: string;
    help_mobile: string;
    open_original: string;
  }>;
  navigation: readonly NavigationItem[];
  contact_button: Readonly<{
    label: string;
    channel: string;
    url: string;
    floating_icon: ImageAsset;
  }>;
  hero: Readonly<{
    eyebrow: string;
    title: string;
    description: string;
    primary_button: string;
    secondary_button: string;
    supporting_text: string;
    video?: HeroVideo;
    image: DescriptiveImageAsset;
  }>;
  problem: Readonly<{
    eyebrow: string;
    title: string;
    description: string;
    cards: readonly (TextCard & Readonly<{ tags: readonly string[] }>)[];
  }>;
  solution: Readonly<{
    eyebrow: string;
    title: string;
    description: string;
    navigation_label: string;
    card_background: ImageAsset;
    modules: readonly SolutionModule[];
  }>;
  differentials: Readonly<{
    eyebrow: string;
    title: string;
    description: string;
    cards: readonly TextCard[];
  }>;
  audience: Readonly<{
    background: ImageAsset;
    title: string;
    groups: readonly Readonly<{
      label: string;
      icon: string;
      class: string;
      points: readonly string[];
    }>[];
  }>;
  cta: Readonly<{
    title: string;
    description: string;
    benefits_label: string;
    benefits: readonly (TextCard & Readonly<{ icon: string }>)[];
    button_label: string;
    supporting_text: string;
  }>;
  footer: Readonly<{
    description: string;
    pillars: string;
    copyright: string;
    links: readonly NavigationItem[];
  }>;
  dashboard: Readonly<{
    title: string;
    heading: string;
    description: string;
    button: string;
    back_button: string;
  }>;
}>;
