import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildRoom, studioEnvironment, ZONE_X } from './room.js';
import { buildLifter } from './lifter.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const rad = THREE.MathUtils.degToRad;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- content
// w and h: meters that must fit on screen. Angles in degrees.
const ZONES = [
  { id: 'entrada', label: 'Entrada', name: 'Entrada', at: [0, 1.72, 0], az: 0, el: 0, w: 1.7, h: 3.5 },
  { id: 'proteccion', label: 'Protección', name: 'Protección', at: [4.6, 1.06, 0.1], az: -8, el: 7, w: 0.98, h: 1.42 },
  { id: 'barras', label: 'Barras', name: 'Barras y discos', at: [9.2, 1.14, -0.1], az: 14, el: 6, w: 1.12, h: 1.55 },
  { id: 'estructuras', label: 'Racks', name: 'Estructuras', at: [14.2, 1.45, 0], az: 26, el: 4, w: 2.1, h: 3.1 },
];
// Points: offset from the center of the piece, angles and distance (0 = whole piece).
const PIECES = [
  { id: 'rodillera-powerlifting', label: 'Rodillera', zone: 'proteccion', section: 'Protección',
    text: 'Pieza principal del catálogo, con su parche de marca. Medidas y color de hilo provisionales.',
    points: [['Completa', [0, 0, 0], 28, 12, 0], ['Tejido', [0.03, 0.06, 0.05], 30, 6, 0.3], ['Ribete', [0, 0.13, 0.03], 18, 30, 0.36], ['Costura', [0, 0.02, -0.05], 172, 8, 0.45]] },
  { id: 'cinturon-palanca', label: 'Cinturón', zone: 'proteccion', section: 'Protección',
    text: 'Versión básica tomada del maniquí. Falta modelar la pieza detallada.',
    points: [['Completo', [0, 0, 0], 20, 24, 0], ['Hebilla', [0, 0, 0.13], 12, 8, 0.5]] },
  { id: 'munequera-powerlifting', label: 'Muñequera', zone: 'proteccion', section: 'Protección',
    text: 'Versión básica tomada del maniquí. Falta modelar la pieza detallada.',
    points: [['Completa', [0, 0, 0], -20, 20, 0]] },
  { id: 'camiseta-dragon', label: 'Camiseta', zone: 'entrada', section: 'Ropa',
    text: 'Con el dragón de la marca al frente. Talla y tela por confirmar.',
    points: [['Frente', [0, 0, 0], 12, 6, 0], ['Espalda', [0, 0, 0], 168, 8, 0]] },
  { id: 'barra-potencia', label: 'Barra', zone: 'barras', section: 'Barras y discos',
    text: 'Moleteado en rombos y mangas cromadas. Medidas provisionales.',
    points: [['Completa', [0, 0, 0], 48, 16, 2.7], ['Moleteado', [0.3, 0, 0], 24, 22, 0.36], ['Manga', [0.86, 0, 0], 40, 18, 0.8]] },
  { id: 'disco-calibrado', label: 'Disco', zone: 'barras', section: 'Barras y discos',
    text: 'Sin peso ni gráfica hasta recibir la ficha del producto.',
    points: [['Cara', [0, 0, 0], 24, 8, 0], ['Canto', [0, 0, 0], 74, 10, 0], ['Buje', [0, 0, 0.01], 26, 14, 0.42]] },
  { id: 'collar-barra', label: 'Collar', zone: 'barras', section: 'Barras y discos',
    text: 'Forma genérica: falta una foto del collar real.',
    points: [['Completo', [0, 0, 0], 40, 18, 0], ['Palanca', [0, 0, 0], -50, 14, 0.4]] },
  { id: 'rack-sentadilla', label: 'Rack', zone: 'estructuras', section: 'Estructuras',
    text: 'Forma genérica para ambientar la sala. El modelo del producto está pendiente.',
    points: [['Completo', [0, 0, 0], 38, 10, 0], ['Barra cargada', [0.75, 0.25, 0.4], 52, 14, 1.7]] },
];
const SECTIONS = ['Protección', 'Barras y discos', 'Estructuras', 'Ropa'];
// The first three open the room; the rest arrive while the visitor looks around.
const FILES = [['maniqui', 756972], ['disco-calibrado', 391908], ['collar-barra', 137344], ['rodillera', 788192], ['barra-potencia', 286432]];
const OPENING = 3;
const zoneOf = (id) => ZONES.find((z) => z.id === id);
const pieceOf = (id) => PIECES.find((p) => p.id === id);

// ---------------------------------------------------------------- scene
const view = $('view');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { /* handled below */ }
if (!renderer) {
  $('enter').hidden = true;
  $('hint').textContent = t('Este dispositivo no puede mostrar la sala en 3D. Prueba con otro navegador o celular.');
} else start(renderer);

async function start(gl) {
  let ratio = Math.min(devicePixelRatio, 2);
  gl.setPixelRatio(ratio);
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.autoUpdate = false; // only when the light moves or a model arrives
  view.append(gl.domElement);
  const canvas = gl.domElement;
  canvas.setAttribute('role', 'img');

  await Promise.race([document.fonts.load('300px "Ma Shan Zheng"', '护铁架').catch(() => 0), new Promise((r) => setTimeout(r, 2500))]);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080607);
  scene.fog = new THREE.Fog(0x080607, 9, 20);
  scene.environment = studioEnvironment(gl);
  scene.environmentIntensity = 0.42;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.04, 40);
  const room = buildRoom(scene);

  // One key light with shadow that travels with the visitor, plus a red rim.
  const key = new THREE.SpotLight(0xfff1e2, 88, 9, rad(27), 0.75, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5;
  const rim = new THREE.PointLight(0xff3a30, 7, 5, 2);
  const back = [-1, 1].map((s) => { const l = new THREE.SpotLight(0xffeedd, 60, 8, rad(34), 0.6, 2); l.userData.side = s; scene.add(l, l.target); return l; }); // edge light from behind
  const fill = new THREE.DirectionalLight(0xffffff, 0.3); // follows the visitor, no shadow
  scene.add(key, key.target, rim, fill, fill.target);

  // -------------------------------------------------------------- pieces
  const live = {};   // piece id -> { root, center, radius }
  const anchors = {}; // piece id -> marker position in the room
  const parts = {};  // model templates
  const box = new THREE.Box3(), v = new THREE.Vector3();

  function register(id, root, anchor) {
    root.updateWorldMatrix(true, true);
    box.setFromObject(root, true);
    live[id] = { root, center: box.getCenter(new THREE.Vector3()), radius: box.getSize(v).length() / 2 };
    anchors[id] = anchor ?? live[id].center.clone();
    root.traverse((o) => { o.userData.piece = id; });
  }
  function place(object, x, y, z, turn = 0) {
    const g = new THREE.Group();
    g.add(object); g.position.set(x, y, z); g.rotation.y = turn;
    scene.add(g);
    return g;
  }
  /** Copy of a mannequin garment standing on its own, base at the origin. */
  function garment(names, tilt = 0) {
    const g = new THREE.Group();
    for (const n of names) {
      const node = parts.maniqui.getObjectByName(n)?.clone(true);
      if (!node) continue;
      node.updateMatrixWorld(true);
      box.setFromObject(node, true);
      const c = box.getCenter(new THREE.Vector3());
      const inner = new THREE.Group();
      node.position.sub(c); inner.add(node); inner.rotation.z = tilt * Math.sign(c.x || 1);
      g.add(inner);
    }
    return g;
  }
  /** Marker on the front of a pedestal, so it never covers the piece. */
  const plate = (x, top, z, radius) => new THREE.Vector3(x, top - 0.1, z + radius);
  const seat = (g) => { g.updateWorldMatrix(true, true); box.setFromObject(g, true); g.position.y -= box.min.y; return g; };

  const px = ZONE_X.proteccion, bx = ZONE_X.barras, rx = ZONE_X.estructuras;
  const tops = {
    mannequin: 0.034, // lifting platform
    knee: room.pedestal(px, -0.12, 0.15, 0.98),
    belt: room.pedestal(px - 0.27, 0.28, 0.215, 0.74),
    wrist: room.pedestal(px + 0.27, 0.28, 0.15, 0.74),
    disc: room.pedestal(bx - 0.12, 0, 0.27, 0.62),
    collar: room.pedestal(bx + 0.36, 0.28, 0.13, 0.84),
  };
  const scenery = room.finish();
  register('rack-sentadilla', scenery.rack, new THREE.Vector3(rx - 0.56, 1.85, 0.34));

  const onLoad = {
    maniqui(root) {
      place(root, 0, tops.mannequin, 0);
      root.updateWorldMatrix(true, true);
      const spot = (n) => root.getObjectByName(n)?.getWorldPosition(new THREE.Vector3());
      const shirt = root.getObjectByName('PD_mannequin_shirt');
      if (shirt) register('camiseta-dragon', shirt, spot('HS_torso')?.add(new THREE.Vector3(0.1, -0.07, 0)));
      menu['cinturon-palanca'] = spot('HS_waist');
      menu['rodillera-powerlifting'] = spot('HS_knee_L');
      menu['munequera-powerlifting'] = spot('HS_wrist_R');
      const slugs = { belt: 'cinturon-palanca', knee: 'rodillera-powerlifting', wrist: 'munequera-powerlifting' };
      root.traverse((o) => { for (const k in slugs) if (o.name.startsWith(`PD_mannequin_${k}`)) o.traverse((c) => { c.userData.piece = slugs[k]; }); });
      const belt = seat(garment(['PD_mannequin_belt']));
      register('cinturon-palanca', place(belt, px - 0.27, tops.belt, 0.28, 0.25), plate(px - 0.27, tops.belt, 0.28, 0.215));
      const wraps = garment(['PD_mannequin_wrist_wrap_L', 'PD_mannequin_wrist_wrap_R'], 0.5);
      wraps.children.forEach((c, i) => c.position.set(i ? 0.065 : -0.065, 0, i ? 0.03 : -0.03));
      register('munequera-powerlifting', place(seat(wraps), px + 0.27, tops.wrist, 0.28), plate(px + 0.27, tops.wrist, 0.28, 0.15));
    },
    rodillera(root) { register('rodillera-powerlifting', place(root, px, tops.knee, -0.12, 0.1), plate(px, tops.knee, -0.12, 0.15)); },
    'disco-calibrado'(root) {
      register('disco-calibrado', place(root, bx - 0.12, tops.disc, 0, -Math.PI / 2), plate(bx - 0.12, tops.disc, 0, 0.27));
      loadRack();
    },
    'barra-potencia'(root) {
      register('barra-potencia', place(root, bx, 1.5, -0.72), new THREE.Vector3(bx + 0.3, 1.532, -0.7));
      loadRack();
    },
    'collar-barra'(root) {
      if (parts.maniqui && parts['disco-calibrado']) lifter = buildLifter(parts.maniqui, { disc: parts['disco-calibrado'], collar: root });
      register('collar-barra', place(root, bx + 0.36, tops.collar, 0.28, -0.9), plate(bx + 0.36, tops.collar, 0.28, 0.13));
      loadRack();
    },
  };
  const menu = {}; // markers on the mannequin
  let lifter = null;

  /** Loaded bar on the rack, once its three models are here. */
  function loadRack() {
    const [bar, disc, collar] = ['barra-potencia', 'disco-calibrado', 'collar-barra'].map((n) => parts[n]);
    if (!bar || !disc || !collar) return;
    const y = 1.45, z = 0.42;
    const put = (o, x, axis, flip) => {
      const c = o.clone(true); // the originals are already placed: copy the geometry only
      c.position.set(0, -axis, 0);
      const g = new THREE.Group(); g.add(c); g.position.set(x, y, z); if (flip) g.rotation.y = Math.PI;
      g.traverse((q) => { q.userData.piece = 'rack-sentadilla'; });
      g.position.x += rx; scenery.rack.add(g);
    };
    put(bar, 0, 0.0315);
    for (const s of [-1, 1]) {
      for (const x of [0.6845, 0.7135]) put(disc, s * x, 0.225, s < 0);
      put(collar, s * 0.741, 0.04958, s < 0);
    }
  }

  // -------------------------------------------------------------- loading
  const loader = new GLTFLoader();
  async function fetchModel(name, onBytes) {
    const res = await fetch(`models/${name}.glb`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    const chunks = []; let bytes = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); bytes += value.length; onBytes?.(bytes);
    }
    const { scene: root } = await loader.parseAsync(await new Blob(chunks).arrayBuffer(), '');
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      for (const t of [o.material.map, o.material.normalMap]) if (t) t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    });
    parts[name] = root;
    await gl.compileAsync(root, camera, scene).catch(() => 0); // no stutter on first sight
    const open = state.piece?.id, waiting = open && !live[open];
    onLoad[name](root);
    litAt = null;
    if (waiting && live[open]) refresh(); else wake(); // never move a visitor who is already looking around
  }
  const failed = [];
  async function loadAll() {
    const enter = $('enter'), first = FILES.slice(0, OPENING), total = first.reduce((n, f) => n + f[1], 0);
    let done = 0;
    for (const [name, size] of FILES) {
      const opening = done < total;
      await fetchModel(name, (b) => { if (opening) enter.textContent = `${t('Cargando')} ${Math.min(99, Math.round(((done + b) / total) * 100))} %`; })
        .catch((e) => { console.error(e); failed.push(name); });
      done += size;
      if (opening && done >= total) { enter.disabled = false; enter.textContent = t('Entrar'); }
    }
    if (failed.length) $('hint').textContent = t('Algunas piezas no cargaron. Recarga la página para intentarlo de nuevo.');
  }

  // -------------------------------------------------------------- camera rig
  // Position is always target + angles + distance, so every move is a smooth rail.
  // m: room light, k: depth of the squat, l: how far the red line has run.
  const cur = { x: 0, y: 1.45, z: 0, az: 0, el: rad(0.6), d: 19, ox: 0, oy: 0, m: 0, k: 1, l: 0 };
  const goal = { ...cur };
  let trip = null, film = null, limits = null, state = { zone: ZONES[0], piece: null, point: 0 }, inside = false;
  const size = { w: 1, h: 1 };

  function insets() {
    const top = 84, wide = size.w >= 900;
    if (!inside) return { top: 0, bottom: size.h * 0.24, right: 0 };
    if (state.piece) return wide ? { top, bottom: 24, right: 384 } : { top, bottom: $('sheet').offsetHeight, right: 0 };
    return { top, bottom: $('nav').offsetHeight, right: 0 };
  }
  function fit(w, h) {
    const i = insets(), t = Math.tan(rad(camera.fov / 2));
    return Math.max((h / 2 / t) * (size.h / Math.max(size.h - i.top - i.bottom, 120)), (w / 2 / (t * camera.aspect)) * (size.w / (size.w - i.right)));
  }
  function aim(travel = true) {
    const i = insets();
    const next = { ox: i.right / 2, oy: (i.bottom - i.top) / 2, m: 1, k: 0, l: 1 };
    if (!inside) {
      Object.assign(next, { x: 0, y: 1.45, z: 0, az: 0, el: rad(0.6), d: 8.2 + fit(3.05, 3.1), m: 0, k: 1, l: 0 });
      limits = { az: rad(8), el: [rad(0.2), rad(5)], d: [next.d, next.d], az0: 0 };
    } else if (state.piece && live[state.piece.id]) {
      const { center, radius } = live[state.piece.id];
      const [, off, az, el, near] = state.piece.points[state.point];
      const whole = fit(radius * 1.75, radius * 1.75);
      Object.assign(next, { x: center.x + off[0], y: center.y + off[1], z: center.z + off[2], az: rad(az), el: rad(el), d: near || whole });
      limits = { az: Infinity, el: [rad(-8), rad(70)], d: [near ? Math.min(near, 0.26 + radius * 0.2) : Math.max(0.26, radius * 1.25), Math.max(whole, next.d) * 1.35], az0: 0 };
    } else {
      const z = state.zone;
      Object.assign(next, { x: z.at[0], y: z.at[1], z: z.at[2], az: rad(z.az), el: rad(z.el), d: fit(z.w, z.h) });
      limits = { az: rad(38), el: [rad(-3), rad(26)], d: [next.d * 0.72, next.d], az0: next.az };
    }
    if (film) { film.end = next; return; }
    // Shortest way around.
    const turn = Math.PI * 2;
    cur.az = next.az + (((cur.az - next.az + Math.PI) % turn) + turn) % turn - Math.PI;
    Object.assign(goal, next);
    if (!travel || calm) { Object.assign(cur, goal); trip = null; }
    else {
      const path = Math.hypot(goal.x - cur.x, goal.z - cur.z) + Math.abs(goal.d - cur.d) * 0.6;
      trip = { from: { ...cur }, t: 0, time: THREE.MathUtils.clamp(0.75 + path * 0.16, 0.8, 2.2), lift: Math.min(Math.abs(goal.x - cur.x) * 0.16, 0.9) };
    }
    wake();
  }

  /** The entrance: the line runs in, the lifter holds the weight, stands up, the room lights. */
  function playEntrance() {
    const from = { ...cur }, keep = { ox: 0, oy: 0 };
    film = { t: 0, end: null, keys: [
      [0, from],
      [2.1, { x: 0, y: 0.8, z: 0, az: rad(2), el: rad(1), d: Math.min(7.6, fit(2.7, 1.8)), m: 0.04, k: 1, l: 0.5, ...keep }],
      [3.9, { x: 0.06, y: 0.78, z: 0, az: rad(38), el: rad(-3), d: fit(1.6, 1.6), m: 0.16, k: 1, l: 0.5, ...keep }],
      [4.8, { x: 0.05, y: 0.79, z: 0, az: rad(33), el: rad(-3), d: fit(1.55, 1.6), m: 0.2, k: 0.97, l: 0.5, ...keep }],
      [6.7, { x: 0, y: 1.3, z: 0, az: rad(12), el: rad(-2), d: fit(1.5, 2.2), m: 0.8, k: 0, l: 0.62, ...keep }],
      [9, null],
    ] };
    document.body.classList.add('film');
    aim();
    wake();
  }
  function endFilm(jump) {
    if (!film) return;
    const end = film.end; film = null;
    document.body.classList.remove('film');
    Object.assign(goal, end);
    if (jump) Object.assign(cur, end);
    aim(false);
  }
  const ease = (t) => t * t * (3 - 2 * t);
  function runFilm(dt) {
    film.t += dt;
    const keys = film.keys.map(([t, k]) => [t, k ?? film.end]);
    if (film.t >= keys.at(-1)[0]) { endFilm(true); return; }
    const i = keys.findLastIndex(([t]) => t <= film.t), [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, u = (film.t - t0) / h;
    const slope = (j, k) => (j <= 0 || j >= keys.length - 1 ? 0 : (keys[j + 1][1][k] - keys[j - 1][1][k]) / (keys[j + 1][0] - keys[j - 1][0]));
    for (const k in cur) {
      if (k === 'm' || k === 'k' || k === 'l') { cur[k] = a[k] + (b[k] - a[k]) * ease(u); continue; }
      const u2 = u * u, u3 = u2 * u;
      cur[k] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * slope(i, k) + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * h * slope(i + 1, k);
    }
  }

  // The dragon breathes and embers rise while nobody touches anything.
  let alive = !calm, time = 0;
  const ambient = () => alive && !state.piece;
  let awake = false, last = 0, slow = 0;
  function wake() { if (!awake) { awake = true; last = performance.now(); requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.12); last = now;
    let moving = false;
    time += dt; room.tick(time);
    if (film) { runFilm(dt); moving = true; }
    else if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.time);
      const e = trip.t < 0.5 ? 4 * trip.t ** 3 : 1 - ((2 - 2 * trip.t) ** 3) / 2;
      for (const k in goal) cur[k] = trip.from[k] + (goal[k] - trip.from[k]) * e;
      cur.d += Math.sin(Math.PI * e) * trip.lift;
      if (trip.t === 1) trip = null;
      moving = true;
    } else {
      const f = 1 - Math.exp(-dt * 11);
      for (const k in goal) {
        const gap = goal[k] - cur[k];
        if (Math.abs(gap) > 0.0004) { cur[k] += gap * f; moving = true; } else cur[k] = goal[k];
      }
    }
    draw();
    // Drop resolution if the phone cannot keep up.
    slow = dt > 0.03 && !document.hidden && document.hasFocus() ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24) {
      if (room.mirror.visible) room.mirror.visible = false; // floor reflection goes first
      else if (alive && !moving) alive = false;
      else if (ratio > 1.25) { ratio = Math.max(1.25, ratio - 0.35); gl.setPixelRatio(ratio); }
      slow = 0;
    }
    if (moving || ambient()) requestAnimationFrame(tick); else awake = false;
  }
  let litAt = null, moodAt = null;
  function draw() {
    if (lifter?.pose(cur.k)) litAt = null;
    const mood = `${cur.m.toFixed(4)} ${cur.l.toFixed(4)}`;
    if (mood !== moodAt) {
      moodAt = mood;
      room.setMood(cur.m, cur.l);
      scene.environmentIntensity = 0.035 + 0.365 * cur.m;
      key.intensity = 88 * cur.m ** 1.6; fill.intensity = 0.3 * cur.m; rim.intensity = 1 + 1.6 * cur.m;
      for (const b of back) b.intensity = 120 - 82 * cur.m;
    }
    const c = Math.cos(cur.el);
    camera.position.set(cur.x + Math.sin(cur.az) * c * cur.d, Math.max(0.12, cur.y + Math.sin(cur.el) * cur.d), Math.max(-2.2, cur.z + Math.cos(cur.az) * c * cur.d));
    camera.lookAt(cur.x, cur.y, cur.z);
    camera.setViewOffset(size.w, size.h, cur.ox, cur.oy, size.w, size.h);
    key.position.set(cur.x + 1.3, 3.7, 2.7); key.target.position.set(cur.x, 0.95, 0);
    for (const b of back) { b.position.set(cur.x + b.userData.side * 1.7, 3.3, -2.0); b.target.position.set(cur.x, 0.85, 0.1); }
    fill.position.copy(camera.position); fill.target.position.set(cur.x, cur.y, cur.z);
    scene.fog.near = Math.max(9, cur.d + 2); scene.fog.far = scene.fog.near + 12;
    rim.position.set(cur.x - 1.5, 1.6, -1.5);
    if (litAt !== cur.x) { gl.shadowMap.needsUpdate = true; litAt = cur.x; }
    gl.render(scene, camera);
    marks();
  }

  // -------------------------------------------------------------- markers
  const markBox = $('marks'), pins = new Map();
  function marks() {
    const show = inside && !state.piece && !trip && !film;
    const shown = {};
    if (show) {
      if (state.zone.id === 'entrada') Object.assign(shown, menu, anchors['camiseta-dragon'] && { 'camiseta-dragon': anchors['camiseta-dragon'] });
      else for (const p of PIECES) if (p.zone === state.zone.id && anchors[p.id]) shown[p.id] = anchors[p.id];
    }
    for (const p of PIECES) {
      let pin = pins.get(p.id);
      const pos = shown[p.id];
      if (!pos) { if (pin) pin.hidden = true; continue; }
      if (!pin) {
        pin = document.createElement('button');
        pin.type = 'button'; pin.className = 'mark'; pin.id = `mark-${p.id}`;
        pin.append(document.createElement('i'), t(p.label));
        pin.onclick = () => go(p.id);
        markBox.append(pin); pins.set(p.id, pin);
      }
      pin.hidden = false;
      v.copy(pos).project(camera);
      const x = ((v.x + 1) / 2) * size.w, y = ((1 - v.y) / 2) * size.h;
      const left = x > size.w - 120;
      pin.classList.toggle('left', left);
      pin.style.transform = `translate(${left ? x + 44 - pin.offsetWidth : x}px,${y}px)`;
    }
  }

  // -------------------------------------------------------------- navigation
  let entering = false; // the entrance plays from the button, not from a direct link
  const go = (id) => { if (location.hash === `#${id}`) route(); else location.hash = id; };
  function route() {
    const id = location.hash.slice(1), piece = pieceOf(id), zone = piece ? zoneOf(piece.zone) : zoneOf(id);
    const wasInside = inside;
    inside = Boolean(zone);
    state = { zone: zone ?? ZONES[0], piece: piece ?? null, point: 0 };
    document.body.classList.toggle('intro', !inside);
    $('intro').classList.toggle('out', inside);
    $('intro').inert = inside;
    if (film && id !== 'entrada') endFilm(false);
    refresh(wasInside || inside);
    if (!wasInside && id === 'entrada' && entering && !calm && lifter) { trip = null; Object.assign(goal, cur); playEntrance(); }
    entering = false;
  }
  function refresh(travel = true) {
    const { zone, piece } = state;
    $('where').textContent = piece ? '' : t(zone.name);
    canvas.setAttribute('aria-label', piece ? `${t('Modelo 3D')}: ${t(piece.label)}` : `Showroom 3D: ${t(zone.name)}`);
    $('nav').hidden = Boolean(piece);
    $('sheet').hidden = !piece;
    for (const b of $('nav').children) { if (b.dataset.id === zone.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
    if (piece) {
      $('s-name').textContent = t(piece.label);
      $('s-text').textContent = t(live[piece.id] ? piece.text : 'Cargando la pieza.');
      $('s-points').replaceChildren(...piece.points.map(([label], i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = t(label); b.id = `point-${i}`;
        b.setAttribute('aria-pressed', i === state.point);
        b.onclick = () => { state.point = i; [...$('s-points').children].forEach((q, j) => q.setAttribute('aria-pressed', j === i)); aim(); };
        return b;
      }));
    }
    aim(travel);
  }
  function step(n) {
    const next = ZONES[ZONES.indexOf(state.zone) + n];
    if (next && inside && !state.piece) go(next.id);
  }
  for (const z of ZONES) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = z.id; b.id = `zone-${z.id}`; b.textContent = t(z.label);
    b.onclick = () => go(z.id);
    $('nav').append(b);
  }
  $('enter').onclick = () => { entering = true; go('entrada'); };
  $('skip').onclick = () => endFilm(true);
  $('replay').onclick = () => { $('list').close(); if (state.piece || state.zone.id !== 'entrada') go('entrada'); setTimeout(() => { trip = null; Object.assign(cur, { x: 0, y: 0.95, z: 0, az: 0, el: rad(1.5), d: fit(2.75, 2.6) + 2, m: 0, k: 1, l: 0, ox: 0, oy: 0 }); playEntrance(); }, 60); };
  if (calm) $('replay').hidden = true;
  $('s-close').onclick = () => go(state.zone.id);
  $('list-open').onclick = () => $('list').showModal();
  $('l-close').onclick = () => $('list').close();
  $('list').onclick = (e) => { if (e.target === $('list')) $('list').close(); };
  for (const s of SECTIONS) {
    const h = document.createElement('h3'); h.textContent = t(s);
    $('l-body').append(h, ...PIECES.filter((p) => p.section === s).map((p) => {
      const b = document.createElement('button'), note = document.createElement('small');
      note.textContent = t(['cinturon-palanca', 'munequera-powerlifting', 'camiseta-dragon'].includes(p.id) ? 'Versión básica' : p.id === 'rack-sentadilla' ? 'Forma genérica' : 'Modelo detallado');
      b.type = 'button'; b.append(t(p.label), note);
      b.onclick = () => { $('list').close(); go(p.id); };
      return b;
    }));
  }
  addEventListener('hashchange', route);
  addEventListener('keydown', (e) => {
    if ($('list').open) return;
    if (film) { if (e.key === 'Escape') endFilm(true); return; }
    if (e.key === 'Escape' && state.piece) go(state.zone.id);
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  // -------------------------------------------------------------- gestures
  const touch = new Map();
  let press = null, pinch = 0;
  const clamp = THREE.MathUtils.clamp;
  function zoom(k) { goal.d = clamp(goal.d * k, limits.d[0], limits.d[1]); wake(); }
  canvas.addEventListener('pointerdown', (e) => {
    if (film) return;
    canvas.setPointerCapture(e.pointerId);
    touch.set(e.pointerId, [e.clientX, e.clientY]);
    press = touch.size === 1 ? { x: e.clientX, y: e.clientY, time: e.timeStamp, moved: 0 } : null;
    pinch = 0;
    if (trip) { trip = null; Object.assign(goal, { ox: goal.ox, oy: goal.oy }); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = touch.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX; p[1] = e.clientY;
    if (touch.size === 2) {
      const [a, b] = [...touch.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom(pinch / gap);
      pinch = gap;
      return;
    }
    if (press) press.moved += Math.abs(dx) + Math.abs(dy);
    const k = state.piece ? 0.0085 : 0.0035;
    goal.az = clamp(goal.az - dx * k, limits.az0 - limits.az, limits.az0 + limits.az);
    goal.el = clamp(goal.el + dy * k, ...limits.el);
    wake();
  });
  const ray = new THREE.Raycaster();
  const release = (e) => {
    touch.delete(e.pointerId); pinch = 0;
    const p = press; press = null;
    if (!p || e.type === 'pointercancel' || !inside || state.piece) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, time = e.timeStamp - p.time;
    if (time < 380 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { step(dx < 0 ? 1 : -1); return; }
    if (p.moved > 10 || time > 500) return;
    ray.setFromCamera(new THREE.Vector2((e.clientX / size.w) * 2 - 1, 1 - (e.clientY / size.h) * 2), camera);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh && !h.object.material.transparent);
    if (hit?.object.userData.piece) go(hit.object.userData.piece);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  let wheelAt = 0;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (state.piece) { zoom(Math.exp(e.deltaY * 0.0012)); return; }
    if (e.timeStamp - wheelAt > 900 && Math.abs(e.deltaY) > 8) { wheelAt = e.timeStamp; step(e.deltaY > 0 ? 1 : -1); }
  }, { passive: false });
  canvas.addEventListener('webglcontextlost', () => { document.body.classList.add('intro'); $('intro').classList.remove('out'); $('hint').textContent = t('El 3D se detuvo. Recarga la página.'); });

  const sizer = new ResizeObserver(() => {
    size.w = view.clientWidth; size.h = view.clientHeight;
    camera.aspect = size.w / size.h;
    gl.setSize(size.w, size.h, false);
    room.resize(size.h * ratio);
    room.mirror.getRenderTarget().setSize(Math.round(size.w * 0.6), Math.round(size.h * 0.6));
    aim(false);
  });
  route();
  sizer.observe(view);
  loadAll();
}
