// The room: everything here is generic scenery built in code, in meters.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildTemple, canvasTexture, fretTexture, latticeTexture, GOLD } from './temple.js';
import { buildDragon } from './dragon.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const RED = 0xde3230;
export const ZONE_X = { entrada: 0, proteccion: 4.6, barras: 9.2, estructuras: 14.2 };
const WALL_Z = -2.4;

const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
const HOT = 0xff5a4c; // core of a lit red strip; its halo carries the brand red

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function buildRoom(scene) {
  const mid = 6.4, len = 32;
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.24, envMapIntensity: 1.7 });
  const steel = std(0x24262a, 0.42, 0.6), chrome = std(0x9a9da3, 0.3, 0.95), plinth = std(0x2a1f21, 0.24, 0.2), rubberBlack = std(0x18191b, 0.7), cap = std(0x1a1719, 0.18, 0.3);
  const hot = glow(HOT, 1.15), warm = glow(0xfff1e0, 1.25);

  // Still scenery is collected per material and merged into one mesh each.
  const buckets = new Map();
  const put = (geo, mat, x, y, z, key = 'room', turn = 0) => {
    if (turn) geo.rotateY(turn);
    geo.translate(x, y, z);
    const id = `${key}|${mat.uuid}`;
    if (!buckets.has(id)) buckets.set(id, { key, mat, list: [] });
    buckets.get(id).list.push(geo.index ? geo.toNonIndexed() : geo);
  };
  const box = (w, h, d, mat, x, y, z, key) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, key);
  const beamBox = (w, h, d, mat, x, y, z, key) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.12), mat, x, y, z, key);
  const rod = (r, length, mat, x, y, z, axis = 'x', key) => {
    const g = new THREE.CylinderGeometry(r, r, length, 20);
    if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
    put(g, mat, x, y, z, key);
  };
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };

  // ---- light made of planes
  const halo = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#777'); r.addColorStop(1, '#000');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const edge = canvasTexture(8, 128, (g) => { // soft strip, no round ends
    const r = g.createLinearGradient(0, 0, 0, 128);
    r.addColorStop(0, '#000'); r.addColorStop(0.42, '#444'); r.addColorStop(0.5, '#fff'); r.addColorStop(0.58, '#444'); r.addColorStop(1, '#000');
    g.fillStyle = r; g.fillRect(0, 0, 8, 128);
  });
  const additive = (color, opacity, map = halo) => new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flat = (w, d, mat, x, y, z) => { const m = mesh(new THREE.PlaneGeometry(w, d), mat, x, y, z); m.rotation.x = -Math.PI / 2; return m; };

  // ---- floor: rubber tiles with flecks, worn unevenly, and a blurred reflection on top
  // ---- (black marble with gold veins)
  const veins = (g) => {
    for (let i = 0; i < 46; i++) {
      let x = rnd() * 1024, y = rnd() * 1024, a = rnd() * 6.3;
      g.strokeStyle = i % 4 ? `rgba(150,140,140,${0.05 + rnd() * 0.12})` : `rgba(226,176,79,${0.35 + rnd() * 0.4})`; g.lineWidth = i % 4 ? 1 + rnd() * 4 : 0.8 + rnd() * 2;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 26; k++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); }
      g.stroke();
    }
  };
  const rubber = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#121113'; g.fillRect(0, 0, 1024, 1024);
    veins(g);
    for (const i of [0, 512]) for (const j of [0, 512]) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + rnd() * 0.05})`; g.fillRect(i, j, 512, 512);
      g.strokeStyle = '#0e0f10'; g.lineWidth = 4; g.strokeRect(i, j, 512, 512);
      g.strokeStyle = '#8a6a30'; g.lineWidth = 2; g.strokeRect(i + 5, j + 5, 502, 502);
    }
  });
  const wear = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 90, c = rnd() > 0.5 ? 255 : 90;
      const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${c},${c},.16)`); q.addColorStop(1, `rgba(${c},${c},${c},0)`);
      g.fillStyle = q; g.fillRect(0, 0, 512, 512);
    }
  }, false);
  for (const [t, s] of [[rubber, 0.5], [wear, 0.19]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len * s, 24 * s); }
  const floor = flat(len, 24, new THREE.MeshStandardMaterial({ map: rubber, roughnessMap: wear, roughness: 0.42, metalness: 0.1 }), mid, 0, 8.6);
  floor.receiveShadow = true;

  const mirror = new Reflector(new THREE.PlaneGeometry(len, 24), {
    textureWidth: 512, textureHeight: 512, multisample: 0,
    shader: {
      name: 'SoftFloor',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.34 } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec4 vUv;
        void main(){ vec2 uv = vUv.xy / vUv.w; vec3 c = vec3(0.0); float sum = 0.0;
          for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) { float w = 1.0 / (1.0 + float(i*i) * 0.35 + float(j*j));
            c += min(texture2D(tDiffuse, uv + vec2(float(j) * 0.005, float(i) * 0.0065)).rgb, vec3(1.2)) * w; sum += w; }
          gl_FragColor = vec4(c / sum * strength, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(mid, 0.003, 8.6);
  Object.assign(mirror.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  scene.add(mirror);

  // ---- shell: black and red lacquer slats, gold fret frieze, lattice panels lit from behind
  const strips = glow(0xfff1e0, 1.1);
  box(len, 5.4, 0.1, std(0x100c0d, 0.5), mid, 2.7, WALL_Z - 0.05);
  const slat = new THREE.MeshStandardMaterial({ color: 0x4a0a09, roughness: 0.28, metalness: 0.1, envMapIntensity: 1.2 });
  for (let i = 0; i < 160; i++) box(0.055, 5.2, 0.07, slat, mid - len / 2 + i * 0.2, 2.6, WALL_Z + 0.035);
  box(len, 0.14, 0.12, std(0x141213, 0.3, 0.2), mid, 0.07, WALL_Z + 0.06);
  box(len, 0.012, 0.012, gold, mid, 0.15, WALL_Z + 0.12);
  const frieze = fretTexture(); frieze.repeat.set(len / 0.22, 1);
  const goldFret = new THREE.MeshStandardMaterial({ color: GOLD, map: frieze, alphaTest: 0.4, metalness: 1, roughness: 0.3, envMapIntensity: 1.7 });
  box(len, 0.3, 0.05, std(0x141213, 0.3, 0.2), mid, 4.75, WALL_Z + 0.1);
  mesh(new THREE.PlaneGeometry(len, 0.22), goldFret, mid, 4.75, WALL_Z + 0.13);
  box(len, 0.018, 0.03, hot, mid, 4.93, WALL_Z + 0.1);
  const wash = mesh(new THREE.PlaneGeometry(len, 2.2), additive(RED, 0.3, edge), mid, 4.75, WALL_Z + 0.14);
  const net = latticeTexture(); net.repeat.set(2, 5);
  const grille = new THREE.MeshStandardMaterial({ color: GOLD, map: net, alphaTest: 0.4, metalness: 1, roughness: 0.32, envMapIntensity: 1.4 });
  for (const x of [-4.2, 3.0, 6.8, 11.0, 15.4, 17.0]) {
    mesh(new THREE.PlaneGeometry(1.5, 4.4), additive(0xc4241a, 0.42), x, 2.4, WALL_Z + 0.08);
    mesh(new THREE.PlaneGeometry(1.0, 2.5), grille, x, 2.3, WALL_Z + 0.12);
    for (const s of [-1, 1]) { box(0.05, 2.6, 0.05, gold, x + s * 0.525, 2.3, WALL_Z + 0.13); box(1.1, 0.05, 0.05, gold, x, 2.3 + s * 1.275, WALL_Z + 0.13); }
  }
  const ceiling = mesh(new THREE.PlaneGeometry(len, 24), std(0x0c0a0b, 0.6), mid, 5.4, 8.6); ceiling.rotation.x = Math.PI / 2;
  box(len, 0.03, 0.05, strips, mid, 5.3, 1.9);

  // ---- red path
  const pathZ = 1.05;
  const line = (w, d) => new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, d), hot);
  const entry = new THREE.Group(); entry.position.set(0, 0.006, 15);
  const e1 = line(0.03, 1), e2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.95), additive(RED, 0.5, edge));
  e1.position.z = -0.5; e2.rotation.set(-Math.PI / 2, 0, Math.PI / 2); e2.position.set(0, 0.004, -0.5);
  entry.add(e1, e2); scene.add(entry);
  const guide = new THREE.Group(); guide.position.set(1.4, 0.006, pathZ);
  const g1 = line(1, 0.03), g2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.95), additive(RED, 0.5, edge));
  g1.position.x = 0.5; g2.rotation.x = -Math.PI / 2; g2.position.set(0.5, 0.004, 0);
  guide.add(g1, g2); scene.add(guide);

  // Gold inlay: rings, fret and clouds around the lifter.
  const medallion = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.32, envMapIntensity: 1.5, transparent: true, depthWrite: false, map: canvasTexture(1024, 1024, (g) => {
    g.translate(512, 512); g.strokeStyle = '#fff'; g.fillStyle = '#fff';
    for (const [r, w] of [[500, 7], [484, 3], [404, 3], [392, 6], [196, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    for (let i = 0; i < 44; i++) { g.save(); g.rotate((i / 44) * Math.PI * 2); g.translate(0, -444); g.lineWidth = 6; g.beginPath(); g.moveTo(-26, 26); g.lineTo(-26, -24); g.lineTo(24, -24); g.lineTo(24, 14); g.lineTo(-8, 14); g.lineTo(-8, -6); g.lineTo(8, -6); g.stroke(); g.restore(); }
    for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2); g.translate(0, -292); g.lineWidth = 7; g.lineCap = 'round';
      for (const m of [-1, 1]) { g.beginPath(); for (let a = 0; a < 9.5; a += 0.2) { const r = 6 + a * 4.6; g.lineTo(m * (30 + Math.cos(a) * r), Math.sin(a) * r - 6); } g.stroke(); }
      g.beginPath(); g.moveTo(-88, 40); g.quadraticCurveTo(0, 78, 88, 40); g.stroke(); g.restore(); }
  }) });
  /** Lifting platform with a lit border. */
  function platform(x, w, z0, z1, key) {
    const d = z0 - z1, z = (z0 + z1) / 2;
    box(w, 0.03, d, std(0x17181a, 0.62), x, 0.015, z, key);
    box(w * 0.46, 0.004, d - 0.12, std(0x26272a, 0.36), x, 0.032, z, key);
    for (const s of [-1, 1]) { box(0.014, 0.004, d - 0.16, gold, x + s * (w / 2 - 0.08), 0.032, z); box(w - 0.16, 0.004, 0.014, gold, x, 0.032, z + s * (d / 2 - 0.08)); }
    const seal = flat(d * 0.92, d * 0.92, medallion, x, 0.0355, z); seal.receiveShadow = true;
    for (const s of [-1, 1]) { box(0.022, 0.012, d, hot, x + s * w / 2, 0.028, z); const m = flat(0.8, d + 0.3, additive(RED, 0.26, edge), x + s * w / 2, 0.036, z); m.rotation.z = Math.PI / 2; m.geometry = new THREE.PlaneGeometry(d, 0.8); }
    for (const q of [z0, z1]) { box(w, 0.012, 0.022, hot, x, 0.028, q); flat(w, 0.8, additive(RED, 0.26, edge), x, 0.036, q); }
  }
  platform(0, 2.8, pathZ, -1.25);
  platform(ZONE_X.estructuras, 2.6, 0.95, -1.15);

  // ---- signs, lamps and beams
  const beams = [];
  const beamMat = (k) => new THREE.ShaderMaterial({
    uniforms: { power: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 n, e; varying float h; void main(){ h = uv.y; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform float power; varying vec3 n, e; varying float h; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.6); gl_FragColor = vec4(vec3(1.0, 0.93, 0.84) * f * (h * h * 0.9 + 0.06) * power, 1.0); }',
  });
  function lamp(x, z, power, tilt = 0) {
    put(new THREE.CylinderGeometry(0.075, 0.1, 0.24, 24), steel, x, 3.5, z); put(new THREE.CylinderGeometry(0.082, 0.082, 0.01, 24), warm, x, 3.378, z);
    const g = new THREE.CylinderGeometry(0.09, 1.05, 3.35, 48, 1, true).translate(0, -1.675, 0);
    const b = mesh(g, beamMat(power), x, 3.37, z); b.rotation.x = tilt; beams.push({ b, power });
  }
  for (const x of Object.values(ZONE_X)) {
    if (!x) continue; // nothing in front of the emblem
    lamp(x, -0.15, 0.2); flat(3.6, 3, additive(0xfff0dd, 0.07), x, 0.012, 0.1);
  }
  // ---- brand scenery
  const temple = buildTemple(scene, { gold, hot, additive, halo, edge });
  const dragon = buildDragon(scene, temple.columns);
  temple.sun(ZONE_X.proteccion + 0.35, 1.72, 0.92, '护');
  temple.sun(ZONE_X.barras - 0.5, 1.75, 0.95, '铁');
  temple.sun(ZONE_X.estructuras - 1.0, 2.0, 1.25, '架');

  // Counter-light behind the lifter: two lamps and a pale haze that cuts the silhouette.
  lamp(-1.5, -1.5, 0.3, 0.12); lamp(1.5, -1.5, 0.3, 0.12);
  const haze = mesh(new THREE.PlaneGeometry(6.4, 5), additive(0xd8b9a4, 0.2), 0, 1.5, -1.7);

  // ---- pedestals
  function pedestal(x, z, radius, height) {
    const b = 0.012, r = radius;
    const profile = [[0, height], [r - 0.03, height], [r - 0.012, height - 0.005], [r - 0.006, height - 0.014]].reverse().map(([a, c]) => new THREE.Vector2(a, c));
    put(new THREE.LatheGeometry(profile, 72), cap, x, 0, z);
    const body = [[r - 0.03, 0], [r - 0.03, 0.05], [r, 0.05 + b], [r, height - 0.04], [r - 0.014, height - 0.036], [r - 0.014, height - 0.014]].map(([a, c]) => new THREE.Vector2(a, c));
    put(new THREE.LatheGeometry(body, 72), plinth, x, 0, z);
    for (const [y, t] of [[height - 0.05, 0.005], [height - 0.135, 0.004], [0.075, 0.005]]) { const g = new THREE.TorusGeometry(r + 0.001, t, 8, 96); g.rotateX(Math.PI / 2); put(g, gold, x, y, z); }
    const key = fretTexture(); key.repeat.set(Math.round((r * 6.283) / 0.062), 1);
    mesh(new THREE.CylinderGeometry(r + 0.002, r + 0.002, 0.066, 72, 1, true), new THREE.MeshStandardMaterial({ color: GOLD, map: key, alphaTest: 0.4, metalness: 1, roughness: 0.3, envMapIntensity: 1.7 }), x, height - 0.0925, z);
    const ring = new THREE.TorusGeometry(r - 0.008, 0.0065, 8, 80); ring.rotateX(Math.PI / 2); put(ring, hot, x, height - 0.026, z);
    const foot = new THREE.TorusGeometry(r - 0.02, 0.004, 6, 80); foot.rotateX(Math.PI / 2); put(foot, hot, x, 0.03, z);
    flat(r * 5.5, r * 5.5, additive(RED, 0.3), x, 0.014, z);
    return height;
  }

  // ---- racks: uprights with numbered-hole pattern, bolts, hooks and safeties
  function rack(x, z, key, full) {
    const hole = rubberBlack;
    for (const sx of [-0.56, 0.56]) {
      for (const dz of [0.3, -0.75]) {
        beamBox(0.075, 2.3, 0.075, steel, x + sx, 1.18, z + dz, key); box(0.16, 0.012, 0.16, steel, x + sx, 0.036, z + dz, key);
        if (full) for (const [bx, bz] of [[-0.055, 0.055], [0.055, 0.055]]) rod(0.009, 0.014, chrome, x + sx + bx, 0.048, z + dz + bz, 'y', key);
      }
      for (const y of [0.12, 2.29]) beamBox(0.075, 0.075, 0.98, steel, x + sx, y, z - 0.225, key);
      if (!full) continue;
      for (let y = 0.35; y < 2.18; y += 0.05) rod(0.0125, 0.003, hole, x + sx, y, z + 0.3385, 'z', key);
      rod(0.024, 0.98, chrome, x + sx, 0.82, z - 0.225, 'z', key); beamBox(0.09, 0.09, 0.03, steel, x + sx, 0.82, z + 0.35, key);
      beamBox(0.05, 0.15, 0.1, chrome, x + sx, 1.39, z + 0.39, key); beamBox(0.05, 0.025, 0.11, rubberBlack, x + sx, 1.427, z + 0.42, key); beamBox(0.05, 0.1, 0.018, chrome, x + sx, 1.47, z + 0.47, key);
      for (const y of [2.22, 2.36, 0.05, 0.19]) rod(0.011, 0.02, chrome, x + sx * 1.075, y, z + 0.3, 'x', key);
      for (const y of [0.45, 0.8]) rod(0.025, 0.26, chrome, x + sx * 1.29, y, z - 0.75, 'x', key); // storage pegs
    }
    for (const [y, dz] of [[2.29, -0.75], [0.12, -0.75]]) beamBox(1.05, 0.075, 0.075, steel, x, y, z + dz, key);
    rod(0.018, 1.08, full ? chrome : steel, x, 2.29, z + 0.3, 'x', key);
  }
  rack(ZONE_X.estructuras, 0, 'rack', true);

  // ---- bars zone: stand, plate tree and dumbbells
  const bx = ZONE_X.barras;
  for (const s of [-0.5, 0.5]) {
    beamBox(0.055, 1.5, 0.055, steel, bx + s, 0.75, -0.75); beamBox(0.09, 0.03, 0.5, steel, bx + s, 0.015, -0.7);
    beamBox(0.05, 0.03, 0.12, chrome, bx + s, 1.5, -0.72); beamBox(0.05, 0.06, 0.015, chrome, bx + s, 1.53, -0.665);
  }
  beamBox(0.95, 0.05, 0.05, steel, bx, 0.3, -0.75);
  const plate = new THREE.LatheGeometry([[0.026, -0.014], [0.06, -0.014], [0.07, -0.009], [0.175, -0.009], [0.185, -0.014], [0.22, -0.014], [0.225, -0.009], [0.225, 0.009], [0.22, 0.014], [0.185, 0.014], [0.175, 0.009], [0.07, 0.009], [0.06, 0.014], [0.026, 0.014]].map(([a, b]) => new THREE.Vector2(a, b)), 56);
  const plates = [];
  const tree = (x, z) => {
    beamBox(0.07, 1.35, 0.07, steel, x, 0.7, z); beamBox(0.55, 0.05, 0.55, steel, x, 0.03, z);
    [[0.32, 0.42, 1], [0.32, 1.0, 0.8]].forEach(([, y, size]) => {
      rod(0.024, 0.62, chrome, x, y, z, 'z');
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) plates.push([x, y, z + s * (0.06 + i * 0.031), size, i === 3]);
    });
  };
  tree(bx + 1.5, -1.0); tree(17.0, 0.35);
  const pm = new THREE.InstancedMesh(plate, std(0xffffff, 0.45), plates.length), m4 = new THREE.Matrix4(), face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  plates.forEach(([x, y, z, s, last], i) => {
    m4.compose(new THREE.Vector3(x, y, z), face, new THREE.Vector3(s, 1, s)); pm.setMatrixAt(i, m4); pm.setColorAt(i, new THREE.Color(last ? 0x8e1512 : 0x1d1e20));
  });
  pm.castShadow = pm.receiveShadow = true; pm.frustumCulled = false; scene.add(pm);
  const groups = {};
  /** Call once every pedestal is placed. */
  function finish() {
    for (const { key, mat, list } of buckets.values()) {
      const m = new THREE.Mesh(mergeGeometries(list.map((g) => { for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); return g; })), mat);
      m.castShadow = !mat.isMeshBasicMaterial; m.receiveShadow = !mat.isMeshBasicMaterial;
      groups[key] ??= new THREE.Group(); groups[key].add(m);
    }
    Object.values(groups).forEach((g) => scene.add(g));
    return groups;
  }
  const lit = strips.color.clone(), hotWall = wash.material.opacity;
  /** mood 0: counter-light only; 1: open showroom. path 0..1: how far the red line has run. */
  function setMood(mood, path) {
    temple.setMood(mood); dragon.setMood(mood);
    strips.color.copy(lit).multiplyScalar(0.04 + 0.96 * mood);
    wash.material.opacity = hotWall * (0.25 + 0.75 * mood);
    haze.material.opacity = 0.2 - 0.15 * mood;
    beams.forEach(({ b, power }, i) => { b.material.uniforms.power.value = power * (i < 3 ? 0.25 + 0.75 * mood : 2.1 - 1.35 * mood); });
    entry.scale.z = Math.max(0.001, Math.min(1, path * 2) * 13.9);
    guide.scale.x = Math.max(0.001, Math.max(0, path * 2 - 1) * 15.5);
  }
  return { pedestal, finish, setMood, mirror, resize: temple.resize, tick(t) { temple.tick(t); dragon.tick(t); } };
}

/** Studio reflections: same warm key and rim as the product viewer. */
export function studioEnvironment(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.03, 0.03, 0.034);
  const panel = (pos, w, h, k, rgb) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  panel([1.8, 2.4, 2.2], 2.2, 2.2, 9, [1, 0.97, 0.93]);
  panel([-2.8, 1.2, -1.4], 1, 2.4, 22, [1, 0.96, 0.91]);
  panel([2.8, 0.8, -1.6], 0.7, 2.4, 14, [1, 0.96, 0.92]);
  panel([-1.6, 0.6, 2.8], 2, 1.6, 3, [0.93, 0.96, 1]);
  panel([0, 2.8, 0], 4, 0.3, 14, [1, 0.97, 0.93]);
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0, 0.05, 50).texture;
}
