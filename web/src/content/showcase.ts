export const PIECES = [
  { slug: "rodillera-powerlifting", camera: { azimuth: 20, elevation: 10 } },
  { slug: "barra-potencia", camera: { azimuth: 18, elevation: 12 } },
  { slug: "disco-calibrado", camera: { azimuth: 30, elevation: 10 } },
  { slug: "collar-barra", camera: { azimuth: 35, elevation: 20 } },
] as const;

export type PieceSlug = (typeof PIECES)[number]["slug"];

export const REPOSITORY_URL = "https://github.com/9hrld3/power-dragon-showcase";
