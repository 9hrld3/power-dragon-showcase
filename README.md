<p align="center"><img src="assets/brand/power-dragon-wordmark.png" alt="Power Dragon" width="420"></p>

<p align="center"><a href="#español">Español</a> · <a href="#english">English</a></p>

<p align="center"><img src="media/showroom.webp" alt="Recorrido por el showroom 3D / Tour of the 3D showroom" width="720"></p>

## Español

Showroom 3D para el equipo de powerlifting **Power Dragon** en Ecuador. Un levantador recibe al visitante en plena sentadilla, la sala se enciende y cada pieza se puede tocar, girar y ver de cerca desde el navegador del celular.

**[Entrar al showroom](https://power-dragon-showcase.vercel.app/) · [Cómo se hizo](https://power-dragon-showcase.vercel.app/caso)**

> Demostración no comercial: sin pedidos, precios ni ventas. Los modelos son provisionales; sus medidas y acabados están por confirmar.

### El caso
**Reto.** El tejido, la costura y el acero se pierden en una foto pequeña. Había que mostrarlos de cerca y con la identidad de la marca, en un archivo que un celular pueda descargar.

**Proceso.** Cuatro versiones: piezas sueltas, una primera sala, una entrada en vivo y la identidad Power Dragon.

| v1 | v2 | v3 | v4 |
|---|---|---|---|
| ![v1](web/public/case/showroom-v1.webp) | ![v2](web/public/case/showroom-v2.webp) | ![v3](web/public/case/showroom-v3.webp) | ![v4](web/public/case/showroom-v4.webp) |

La rodillera necesitó tres intentos: gris y lavada, demasiado negra para leer el tejido, y por fin tela.

| 1 | 2 | 3 |
|---|---|---|
| ![1](web/public/case/rodillera-v1.webp) | ![2](web/public/case/rodillera-v2.webp) | ![3](web/public/case/rodillera-v3.webp) |

**Resultado.** Un recorrido con cuatro zonas y ocho piezas, en español e inglés. Los modelos del showroom suman 2,4 MB. Cinturón, muñequera, camiseta y rack son todavía versiones básicas.

### Qué hay en el repositorio
| Carpeta | Contenido |
|---|---|
| `web/public/showroom/` | El showroom: Three.js sin framework |
| `web/src/` | La página del caso, con visor de piezas (Next.js, React Three Fiber) |
| `assets/blender/scripts/` | Scripts de Python que generan los modelos en Blender 5.1 |
| `pipeline/`, `data/` | Validador del catálogo con pruebas, y catálogo de demostración |

### Decisiones técnicas
- El levantador no usa esqueleto: se mueve entre ocho poses calculadas en el navegador.
- Si el teléfono va lento, la sala baja sus reflejos y su resolución.
- Los modelos del visor de piezas bajaron de 2,4 a 0,4 MB con Meshopt y WebP, sin reducir triángulos.
- Sin WebGL, el visor de piezas deja una imagen y el showroom muestra un aviso.

### Ejecutarlo
Requiere Node 22 o superior.

```sh
cd web
npm ci
npm run build
npm start
```

Abre `http://localhost:3000`.

### Derechos
Power Dragon y su logotipo pertenecen a sus titulares y se usan con autorización. Este repositorio no tiene licencia abierta: código, modelos e imágenes, todos los derechos reservados.

<img src="web/public/brand/ecuador.svg" alt="Bandera de Ecuador" width="28" height="21" align="center"> **HRLD CORP - Harold Charro López**

---

## English

3D showroom for **Power Dragon** powerlifting gear in Ecuador. A lifter greets the visitor mid-squat, the room lights up, and each piece can be tapped, turned and seen up close in the phone browser.

**[Enter the showroom](https://power-dragon-showcase.vercel.app/en) · [How it was made](https://power-dragon-showcase.vercel.app/en/case)**

> Non-commercial demo: no orders, prices or sales. The models are provisional; their measurements and finishes are still to be confirmed.

### The case
**Challenge.** Knit, stitching and steel get lost in a small photo. They had to be seen up close, with the brand's identity, in a file a phone can download.

**Process.** Four versions: single pieces, a first room, a live entrance and the Power Dragon identity.

| v1 | v2 | v3 | v4 |
|---|---|---|---|
| ![v1](web/public/case/showroom-v1.webp) | ![v2](web/public/case/showroom-v2.webp) | ![v3](web/public/case/showroom-v3.webp) | ![v4](web/public/case/showroom-v4.webp) |

The knee sleeve took three tries: gray and washed out, too black to read the knit, and finally fabric.

| 1 | 2 | 3 |
|---|---|---|
| ![1](web/public/case/rodillera-v1.webp) | ![2](web/public/case/rodillera-v2.webp) | ![3](web/public/case/rodillera-v3.webp) |

**Result.** A tour with four zones and eight pieces, in Spanish and English. The showroom models add up to 2.4 MB. Belt, wrist wraps, T-shirt and rack are still basic versions.

### What is in the repository
| Folder | Contents |
|---|---|
| `web/public/showroom/` | The showroom: Three.js with no framework |
| `web/src/` | The case study page, with a piece viewer (Next.js, React Three Fiber) |
| `assets/blender/scripts/` | Python scripts that generate the models in Blender 5.1 |
| `pipeline/`, `data/` | Catalog validator with tests, and the demo catalog |

### Technical decisions
- The lifter has no skeleton: it moves between eight poses computed in the browser.
- If the phone struggles, the room lowers its reflections and resolution.
- The piece viewer's models went from 2.4 to 0.4 MB with Meshopt and WebP, with no triangle reduction.
- Without WebGL, the piece viewer keeps an image and the showroom shows a notice.

### Run it
Requires Node 22 or later.

```sh
cd web
npm ci
npm run build
npm start
```

Open `http://localhost:3000/en`.

### Rights
Power Dragon and its logo belong to their owners and are used with authorization. This repository has no open license: code, models and images, all rights reserved.

<img src="web/public/brand/ecuador.svg" alt="Flag of Ecuador" width="28" height="21" align="center"> **HRLD CORP - Harold Charro López**
