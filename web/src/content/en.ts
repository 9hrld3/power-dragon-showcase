import type { Messages } from "./messages";

export const en: Messages = {
  lang: "en",
  otherLocale: { href: "/", label: "Español", lang: "es" },
  site: {
    title: "Power Dragon Ecuador · 3D Showcase",
    description: "Power Dragon powerlifting gear in 3D: turn each piece and get close to the stitching.",
    demoBanner: "Demo: no real orders or sales.",
    brandAlt: "Power Dragon",
  },
  hero: {
    title: "Under the bar",
    intro: "Knee sleeves, belt, wrist wraps and T-shirt, worn the way they are used. Turn the lifter and get closer.",
    alt: "Powerlifter mannequin wearing the dragon T-shirt, belt, wrist wraps and knee sleeves, with the bar on its back",
    action: "See the pieces",
  },
  pieces: {
    title: "Piece by piece",
    choose: "Choose a piece",
    provisional: "Provisional model: measurements and finishes to be confirmed.",
    weight: "Download",
    triangles: "Triangles",
    pending: "…",
    items: {
      "rodillera-powerlifting": {
        name: "Knee sleeve",
        note: "Knit fabric, red binding and a sewn label. Get close to the label, then turn it to see the back seam.",
        alt: "Black knee sleeve with red binding and a Power Dragon label",
      },
      "barra-potencia": {
        name: "Bar",
        note: "Black oxide shaft with knurling and chrome sleeves. Get close to the middle to see the diamond knurl.",
        alt: "Black power bar with chrome sleeves",
      },
      "disco-calibrado": {
        name: "Plate",
        note: "The face is blank on purpose: weight, colors and markings are waiting for the product sheet.",
        alt: "Dark gray plate with a metal bushing and no lettering",
      },
      "collar-barra": {
        name: "Collar",
        note: "Black body with a red locking lever.",
        alt: "Black bar collar with a red lever",
      },
    },
  },
  details: {
    title: "Up close",
    items: {
      "detalle-camiseta": {
        caption: "Dragon T-shirt and lever belt",
        alt: "Mannequin torso with the dragon T-shirt and the lever belt",
      },
      "detalle-etiqueta": {
        caption: "Knee sleeve label",
        alt: "Label with the Power Dragon logo sewn on the knee sleeve",
      },
      "detalle-moleteado": { caption: "Bar knurling", alt: "Diamond knurling on the bar shaft" },
    },
  },
  process: {
    title: "How it is made",
    steps: [
      { name: "Blender", text: "A Python script generates each piece, so any measurement can be corrected and exported again." },
      { name: "glTF", text: "Meshopt and WebP take the five models from 3.3 MB down to 0.6 MB in total." },
      { name: "Web", text: "Next.js and React Three Fiber. The 3D loads when you reach it; without WebGL or with data saving on, the image stays." },
    ],
  },
  footer: {
    rights:
      "Power Dragon and its logo belong to their owners and are used with authorization. Code and models: all rights reserved.",
    credit: "Design and development: HRLD CORP",
  },
  viewer: {
    open: "View in 3D",
    close: "Close 3D",
    retry: "Try again",
    loading: "Loading 3D model",
    errors: {
      webgl: "This device cannot show the 3D view. Here is the image instead.",
      load: "The 3D model could not be loaded. Here is the image instead.",
      interrupted: "The 3D view stopped. You can try again; here is the image meanwhile.",
      timeout: "Loading took too long. Here is the image instead.",
    },
    saveData: "Data saving is on. The 3D model downloads only if you ask for it.",
  },
};
