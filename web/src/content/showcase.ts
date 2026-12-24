export const PIECES = [
  { slug: "rodillera-powerlifting", camera: { azimuth: 20, elevation: 10 } },
  { slug: "barra-potencia", camera: { azimuth: 18, elevation: 12 } },
  { slug: "disco-calibrado", camera: { azimuth: 30, elevation: 10 } },
  { slug: "collar-barra", camera: { azimuth: 35, elevation: 20 } },
] as const;

export const DETAILS = [
  { image: "detalle-camiseta", width: 1100, height: 1000 },
  { image: "detalle-etiqueta", width: 1280, height: 720 },
  { image: "detalle-moleteado", width: 1280, height: 720 },
] as const;

export type PieceSlug = (typeof PIECES)[number]["slug"];
export type DetailImage = (typeof DETAILS)[number]["image"];
