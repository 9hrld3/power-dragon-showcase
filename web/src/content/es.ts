import type { Messages } from "./messages";

export const es: Messages = {
  lang: "es-EC",
  otherLocale: { href: "/en", label: "English", lang: "en" },
  site: {
    title: "Power Dragon Ecuador · Vitrina 3D",
    description: "Equipo de powerlifting Power Dragon en 3D: gira cada pieza y acércate a la costura.",
    demoBanner: "Demostración: sin pedidos ni ventas reales.",
    brandAlt: "Power Dragon",
  },
  hero: {
    title: "Bajo la barra",
    intro: "Rodilleras, cinturón, muñequeras y camiseta, puestos como se usan. Gira al levantador y acércate.",
    alt: "Maniquí de powerlifter con camiseta del dragón, cinturón, muñequeras y rodilleras, con la barra en la espalda",
    action: "Ver las piezas",
  },
  pieces: {
    title: "Pieza por pieza",
    choose: "Elige una pieza",
    provisional: "Modelo provisional: medidas y acabados por confirmar.",
    weight: "Descarga",
    triangles: "Triángulos",
    pending: "…",
    items: {
      "rodillera-powerlifting": {
        name: "Rodillera",
        note: "Tejido de punto, ribete rojo y etiqueta cosida. Acércate a la etiqueta y luego gira para ver la costura trasera.",
        alt: "Rodillera negra con ribete rojo y etiqueta de Power Dragon",
      },
      "barra-potencia": {
        name: "Barra",
        note: "Eje de óxido negro con moleteado y mangas cromadas. Acércate al centro para ver el rombo del moleteado.",
        alt: "Barra de potencia negra con mangas cromadas",
      },
      "disco-calibrado": {
        name: "Disco",
        note: "La cara va lisa a propósito: el peso, los colores y las marcas esperan la ficha del producto.",
        alt: "Disco gris oscuro con buje metálico, sin rotular",
      },
      "collar-barra": {
        name: "Collar",
        note: "Cuerpo negro y palanca roja de cierre.",
        alt: "Collar de barra negro con palanca roja",
      },
    },
  },
  details: {
    title: "De cerca",
    items: {
      "detalle-camiseta": {
        caption: "Camiseta del dragón y cinturón de palanca",
        alt: "Torso del maniquí con la camiseta del dragón y el cinturón de palanca",
      },
      "detalle-etiqueta": {
        caption: "Etiqueta de la rodillera",
        alt: "Etiqueta cosida con el logo de Power Dragon sobre la rodillera",
      },
      "detalle-moleteado": { caption: "Moleteado de la barra", alt: "Moleteado en rombo del eje de la barra" },
    },
  },
  process: {
    title: "Cómo está hecho",
    steps: [
      { name: "Blender", text: "Cada pieza se genera con un script de Python, así que cualquier medida se corrige y se vuelve a exportar." },
      { name: "glTF", text: "Meshopt y WebP reducen los cinco modelos de 3,3 MB a 0,6 MB en total." },
      { name: "Web", text: "Next.js y React Three Fiber. El 3D carga al llegar a él; sin WebGL o con ahorro de datos queda la imagen." },
    ],
  },
  footer: {
    rights:
      "Power Dragon y su logotipo pertenecen a sus titulares y se usan con autorización. Código y modelos: todos los derechos reservados.",
    credit: "Diseño y desarrollo: HRLD CORP",
  },
  viewer: {
    open: "Ver en 3D",
    close: "Cerrar 3D",
    retry: "Reintentar",
    loading: "Cargando modelo 3D",
    errors: {
      webgl: "Este dispositivo no puede mostrar el 3D. Te dejamos la imagen.",
      load: "No pudimos cargar el modelo 3D. Te dejamos la imagen.",
      interrupted: "El 3D se detuvo. Puedes reintentar; mientras tanto te dejamos la imagen.",
      timeout: "La carga tardó demasiado. Te dejamos la imagen.",
    },
    saveData: "Tienes activo el ahorro de datos. El 3D se descarga solo si lo pides.",
  },
};
