<p align="center"><img src="assets/brand/power-dragon-wordmark.png" alt="Power Dragon" width="420"></p>

<p align="center"><a href="#español">Español</a> · <a href="#english">English</a></p>

![Maniquí con camiseta del dragón, cinturón de palanca y muñequeras / Mannequin with dragon T-shirt, lever belt and wrist wraps](web/public/posters/detalle-camiseta.webp)

## Español

Vitrina 3D de equipo de powerlifting **Power Dragon** en Ecuador: un maniquí vestido y cuatro piezas que se giran y se acercan desde el celular o la computadora.

> Demostración no comercial: sin pedidos, precios ni ventas. Los modelos son provisionales; sus medidas y acabados están por confirmar.

### Qué incluye
| Carpeta | Contenido |
|---|---|
| `web/` | Página en español e inglés con visor 3D (Next.js, React Three Fiber) |
| `assets/blender/scripts/` | Scripts de Python que generan los modelos en Blender 5.1 |
| `pipeline/` | Validador del catálogo, con pruebas |
| `data/` | Catálogo de demostración y su esquema |

### Modelos
| Pieza | Original | Web |
|---|---|---|
| Maniquí vestido | 1080 KB | 235 KB |
| Rodillera | 1544 KB | 234 KB |
| Barra | 284 KB | 66 KB |
| Disco | 383 KB | 63 KB |
| Collar | 134 KB | 28 KB |

Optimizados con glTF-Transform (Meshopt y WebP), sin reducir triángulos.

### Cómo verla
Requiere Node 22 o superior.

```sh
cd web
npm ci
npm run build
npm start
```

Abre `http://localhost:3000` (español) o `http://localhost:3000/en` (inglés).

### Decisiones del visor
- El 3D se descarga al llegar a él. Sin WebGL o con ahorro de datos queda una imagen.
- El modelo y su decodificador salen del propio sitio, sin CDN externos.
- Se puede desplazar la página con un dedo fuera del modelo, y cerrar el 3D en cualquier momento.

### Derechos
Power Dragon y su logotipo pertenecen a sus titulares y se usan con autorización. Este repositorio no tiene licencia abierta: código, modelos e imágenes, todos los derechos reservados.

Diseño y desarrollo: **HRLD CORP**

---

## English

3D showcase of **Power Dragon** powerlifting gear in Ecuador: a dressed mannequin and four pieces you can turn and zoom on a phone or a computer.

> Non-commercial demo: no orders, prices or sales. The models are provisional; their measurements and finishes are still to be confirmed.

### What is inside
| Folder | Contents |
|---|---|
| `web/` | Spanish and English page with a 3D viewer (Next.js, React Three Fiber) |
| `assets/blender/scripts/` | Python scripts that generate the models in Blender 5.1 |
| `pipeline/` | Catalog validator, with tests |
| `data/` | Demo catalog and its schema |

### Models
| Piece | Original | Web |
|---|---|---|
| Dressed mannequin | 1080 KB | 235 KB |
| Knee sleeve | 1544 KB | 234 KB |
| Bar | 284 KB | 66 KB |
| Plate | 383 KB | 63 KB |
| Collar | 134 KB | 28 KB |

Optimized with glTF-Transform (Meshopt and WebP), with no triangle reduction.

### Run it
Requires Node 22 or later.

```sh
cd web
npm ci
npm run build
npm start
```

Open `http://localhost:3000` (Spanish) or `http://localhost:3000/en` (English).

### Viewer decisions
- The 3D downloads when you reach it. Without WebGL, or with data saving on, an image stays in its place.
- The model and its decoder are served by the site itself, with no external CDN.
- One finger scrolls the page outside the model, and the 3D view can be closed at any time.

### Rights
Power Dragon and its logo belong to their owners and are used with authorization. This repository has no open license: code, models and images, all rights reserved.

Design and development: **HRLD CORP**
