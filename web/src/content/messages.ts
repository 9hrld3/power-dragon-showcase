import type { ViewerFailure } from "@/components/viewer/ViewerCanvas";
import type { DetailImage, PieceSlug } from "./showcase";

/** Every locale must provide the same texts. */
export interface Messages {
  lang: string;
  otherLocale: { href: string; label: string; lang: string };
  site: { title: string; description: string; demoBanner: string; brandAlt: string };
  hero: { title: string; intro: string; alt: string; action: string };
  pieces: {
    title: string;
    choose: string;
    provisional: string;
    weight: string;
    triangles: string;
    pending: string;
    items: Record<PieceSlug, { name: string; note: string; alt: string }>;
  };
  details: { title: string; items: Record<DetailImage, { caption: string; alt: string }> };
  process: { title: string; steps: { name: string; text: string }[] };
  footer: { rights: string; credit: string };
  viewer: {
    open: string;
    close: string;
    retry: string;
    loading: string;
    errors: Record<ViewerFailure, string>;
    saveData: string;
  };
}
