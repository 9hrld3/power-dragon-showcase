import type { Messages } from "./messages";

export const en: Messages = {
  lang: "en",
  otherLocale: { href: "/caso", label: "Español", lang: "es" },
  site: {
    title: "Power Dragon Ecuador · How the 3D showroom was made",
    description: "Case study: a 3D showroom for powerlifting gear that you walk through on your phone.",
    demoBanner: "Demo: no real orders or sales.",
    brandAlt: "Power Dragon",
  },
  hero: {
    title: "A store you walk into",
    intro: "3D showroom for Power Dragon powerlifting gear in Ecuador. It runs in the phone browser, with nothing to install.",
    alt: "Tour of the showroom: the lifter squats, the room lights up and the camera moves through the zones",
    action: "Enter the showroom",
    href: "/en",
  },
  challenge: {
    title: "The challenge",
    text: "Knit, stitching and steel get lost in a small photo. They had to be seen up close, with the brand's identity, in a file a phone can download.",
  },
  versions: {
    title: "From a viewer to a room",
    items: [
      { image: "showroom-v1", caption: "v1. Single pieces to turn. It showed the product, not the store." },
      { image: "showroom-v2", caption: "v2. First room with four zones and the mannequin as the menu." },
      { image: "showroom-v3", caption: "v3. The lifter greets you mid-squat and the light rises with the lift." },
      { image: "showroom-v4", caption: "v4. Brand identity: moon gate, lacquer, gold and a dragon that crosses the store." },
    ],
  },
  sleeve: {
    title: "Three tries at a knee sleeve",
    text: "The first came out gray and washed out. The second went black: the knit and folds could not be read, and it failed review. The third brought the fabric back with better light and texture.",
    alt: (version: number) => `Knee sleeve, version ${version}`,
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
  process: {
    title: "How it is made",
    steps: [
      { name: "Blender", text: "A Python script generates each product: when a measurement changes, it is corrected and exported again." },
      { name: "Room", text: "Built in code with Three.js: columns, lanterns, dragon and lights. The lifter moves between eight poses computed in the browser." },
      { name: "Weight", text: "The showroom models add up to 2.4 MB. The ones in this page's viewer went from 2.4 to 0.4 MB with Meshopt and WebP." },
      { name: "Phone", text: "If the phone struggles, the room lowers its reflections and resolution. No animations for people who have them turned off." },
    ],
  },
  footer: {
    rights:
      "Power Dragon and its logo belong to their owners and are used with authorization. Code and models: all rights reserved.",
    source: "Code on GitHub",
    credit: "HRLD CORP - Harold Charro López",
    flagAlt: "Flag of Ecuador",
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
