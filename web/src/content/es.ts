import type { Messages } from "./messages";

export const es: Messages = {
  lang: "es-EC",
  otherLocale: { href: "/en/case", label: "English", lang: "en" },
  site: {
    title: "Power Dragon Ecuador · Cómo se hizo el showroom 3D",
    description: "Caso de estudio: un showroom 3D de equipo de powerlifting que se recorre desde el celular.",
    demoBanner: "Demostración: sin pedidos ni ventas reales.",
    brandAlt: "Power Dragon",
  },
  hero: {
    title: "Una tienda a la que se entra",
    intro: "Showroom 3D para el equipo de powerlifting Power Dragon en Ecuador. Se recorre desde el navegador del celular, sin instalar nada.",
    alt: "Recorrido por el showroom: el levantador hace una sentadilla, se enciende la sala y la cámara pasa por las zonas",
    action: "Entrar al showroom",
    href: "/",
  },
  challenge: {
    title: "El reto",
    text: "El tejido, la costura y el acero se pierden en una foto pequeña. Había que mostrarlos de cerca y con la identidad de la marca, en un archivo que un celular pueda descargar.",
  },
  versions: {
    title: "De un visor a una sala",
    items: [
      { image: "showroom-v1", caption: "v1. Piezas sueltas para girar. Mostraba el producto, no la tienda." },
      { image: "showroom-v2", caption: "v2. Primera sala con cuatro zonas y el maniquí como menú." },
      { image: "showroom-v3", caption: "v3. El levantador recibe en plena sentadilla y la luz sube con él." },
      { image: "showroom-v4", caption: "v4. Identidad de marca: puerta lunar, laca, oro y un dragón que cruza la tienda." },
    ],
  },
  sleeve: {
    title: "Tres intentos de rodillera",
    text: "La primera quedó gris y lavada. La segunda se fue a negro: no se leían el tejido ni los pliegues y no pasó la revisión. La tercera recuperó la tela con mejor luz y textura.",
    alt: (version: number) => `Rodillera, versión ${version}`,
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
  process: {
    title: "Cómo está hecho",
    steps: [
      { name: "Blender", text: "Cada producto se genera con un script de Python: si cambia una medida, se corrige y se vuelve a exportar." },
      { name: "Sala", text: "Se construye con código en Three.js: columnas, faroles, dragón y luces. El levantador se mueve entre ocho poses calculadas en el navegador." },
      { name: "Peso", text: "Los modelos del showroom suman 2,4 MB. Los del visor de esta página bajaron de 2,4 a 0,4 MB con Meshopt y WebP." },
      { name: "Celular", text: "Si el teléfono va lento, la sala baja sus reflejos y su resolución. Sin animaciones si la persona las tiene desactivadas." },
    ],
  },
  footer: {
    rights:
      "Power Dragon y su logotipo pertenecen a sus titulares y se usan con autorización. Código y modelos: todos los derechos reservados.",
    source: "Código en GitHub",
    credit: "HRLD CORP - Harold Charro López",
    flagAlt: "Bandera de Ecuador",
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
