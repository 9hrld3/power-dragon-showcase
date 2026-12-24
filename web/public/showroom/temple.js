// Power Dragon scenery: logo in relief, moon gate, lacquer columns, lanterns, embers.
import * as THREE from 'three';
import { WORDMARK, DRAGON } from './brand/brand.js';

const V2 = THREE.Vector2;
export const GOLD = 0xe2b04f, LACQUER = 0x8f0f0d;

export function canvasTexture(w, h, paint, color = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Classic key fret, one repeat per tile. White on transparent. */
export const fretTexture = () => {
  const t = canvasTexture(128, 128, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineJoin = 'miter';
    g.beginPath(); g.moveTo(0, 8); g.lineTo(128, 8); g.moveTo(0, 120); g.lineTo(128, 120); g.stroke();
    g.beginPath(); g.moveTo(0, 100); g.lineTo(14, 100); g.lineTo(14, 28); g.lineTo(104, 28); g.lineTo(104, 82); g.lineTo(46, 82); g.lineTo(46, 55); g.lineTo(76, 55); g.stroke();
    g.beginPath(); g.moveTo(14, 100); g.lineTo(128, 100); g.stroke();
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

/** Ice-ray style window lattice. */
export const latticeTexture = () => {
  const t = canvasTexture(256, 256, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineJoin = 'miter';
    const box = (i) => g.strokeRect(i, i, 256 - 2 * i, 256 - 2 * i);
    box(0); box(74);
    g.beginPath();
    for (const s of [0, 1, 2, 3]) {
      g.save(); g.translate(128, 128); g.rotate((s * Math.PI) / 2);
      g.moveTo(-128, -92); g.lineTo(-54, -92); g.moveTo(-92, -128); g.lineTo(-92, -54); g.moveTo(-54, -128); g.lineTo(-54, -54); g.moveTo(-20, -54); g.lineTo(-20, -128); g.moveTo(20, -54); g.lineTo(20, -128);
      g.restore();
    }
    g.stroke();
    g.beginPath(); g.moveTo(128, 82); g.lineTo(174, 128); g.lineTo(128, 174); g.lineTo(82, 128); g.closePath(); g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

function relief(art, height, depth, bevel) {
  const shapes = art.shapes.map(([outer, ...holes]) => {
    const s = new THREE.Shape(outer.map(([x, y]) => new V2(x * height, y * height)));
    s.holes = holes.map((h) => new THREE.Path(h.map(([x, y]) => new V2(x * height, y * height))));
    return s;
  });
  return new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 });
}

export function buildTemple(scene, { gold, hot, additive, halo, edge }) {
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const lacquer = new THREE.MeshStandardMaterial({ color: LACQUER, roughness: 0.2, metalness: 0.1, envMapIntensity: 1.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0d0c0d, roughness: 0.24, metalness: 0.25, envMapIntensity: 1.2 });
  const parts = []; // [material, base color, dark, lit]
  const glowing = (mat, dark, lit) => { parts.push([mat, mat.color.clone(), dark, lit]); return mat; };

  // ---- the emblem: monumental plate, dragon and wordmark in relief
  const EY = 3.08, ER = 1.5, EZ = -2.1;
  const ember = mesh(new THREE.PlaneGeometry(7.6, 7.6), additive(0xe0281f, 0.9, halo), 0, EY, EZ - 0.2);
  const plate = new THREE.LatheGeometry([[0, 0.05], [1.12, 0.05], [1.16, 0.075], [1.2, 0.05], [1.36, 0.05], [1.42, 0.09], [ER, 0.09], [ER, -0.1], [0, -0.1]].map(([a, b]) => new V2(a, b)).reverse(), 128).rotateX(Math.PI / 2);
  const disc = mesh(plate, black, 0, EY, EZ); disc.receiveShadow = true;
  for (const [r, w] of [[1.455, 0.028], [1.16, 0.012]]) mesh(new THREE.TorusGeometry(r, w, 12, 160), gold, 0, EY, EZ + 0.09);
  const rim = mesh(new THREE.TorusGeometry(ER + 0.045, 0.02, 8, 160), hot, 0, EY, EZ - 0.06);
  const fret = fretTexture(); fret.repeat.set(1 / 1, 1);
  const band = new THREE.RingGeometry(1.215, 1.35, 160, 1), bp = band.attributes.position, bu = band.attributes.uv;
  for (let i = 0; i < bp.count; i++) { const a = Math.atan2(bp.getY(i), bp.getX(i)); bu.setXY(i, ((i % 161) / 160) * 60, Math.hypot(bp.getX(i), bp.getY(i)) > 1.28 ? 1 : 0); void a; }
  mesh(band, new THREE.MeshStandardMaterial({ color: GOLD, map: fret, alphaTest: 0.4, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 }), 0, EY, EZ + 0.053);

  const art = new THREE.TextureLoader().load('brand/dragon.webp');
  art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = 8;
  const H = 1.56, dragon = relief(DRAGON, H, 0.09, 0.012), dp = dragon.attributes.position, du = dragon.attributes.uv;
  for (let i = 0; i < dp.count; i++) du.setXY(i, dp.getX(i) / (DRAGON.width * H) + 0.5, dp.getY(i) / H + 0.5);
  const face = glowing(new THREE.MeshBasicMaterial({ map: art, toneMapped: false }), 0.05, 1.05);
  mesh(dragon, [face, gold], 0, EY + 0.3, EZ + 0.1);

  const letter = glowing(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xde3230), toneMapped: false }), 0.1, 1.12);
  const word = relief(WORDMARK, 0.34, 0.07, 0);
  mesh(word, [letter, gold], 0, 2.29, EZ + 0.27);
  for (const [w, h, d, mat] of [[2.42, 0.56, 0.1, gold], [2.38, 0.52, 0.12, black]]) mesh(new THREE.BoxGeometry(w, h, d), mat, 0, 2.29, EZ + 0.19);
  const wordGlow = mesh(new THREE.PlaneGeometry(2.36, 0.5), additive(0xde3230, 0.2, halo), 0, 2.29, EZ + 0.262);

  // ---- moon gate: a wall with a round opening
  const GZ = 8.2, GY = 1.46, GR = 1.44;
  const wall = new THREE.Shape([[-9, 0], [9, 0], [9, 5.4], [-9, 5.4]].map(([x, y]) => new V2(x, y)));
  wall.holes = [new THREE.Path().absarc(0, GY, GR, 0, Math.PI * 2, true)];
  const gate = new THREE.Group(); scene.add(gate);
  const into = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); gate.add(m); return m; };
  into(new THREE.ExtrudeGeometry(wall, { depth: 0.24, bevelEnabled: false, curveSegments: 96 }), black, 0, 0, GZ - 0.12);
  into(new THREE.TorusGeometry(GR, 0.115, 24, 128), lacquer, 0, GY, GZ);
  for (const [r, z] of [[GR + 0.125, 0.13], [GR - 0.1, 0.08]]) into(new THREE.TorusGeometry(r, 0.017, 10, 128), gold, 0, GY, GZ + z);
  into(new THREE.TorusGeometry(GR - 0.118, 0.008, 8, 128), hot, 0, GY, GZ + 0.02);
  const lattice = latticeTexture(); lattice.repeat.set(3, 6);
  const grille = new THREE.MeshStandardMaterial({ color: GOLD, map: lattice, alphaTest: 0.4, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 });
  for (const s of [-1, 1]) {
    into(new THREE.PlaneGeometry(2.1, 4.2), additive(0xb01c14, 0.5, halo), s * 3.25, 2.3, GZ + 0.125);
    into(new THREE.PlaneGeometry(1.9, 3.8), grille, s * 3.25, 2.2, GZ + 0.14);
  }

  // ---- lacquer columns
  const columns = [[-1.98, -1.6, 0.17], [1.98, -1.6, 0.17], [6.9, -1.15, 0.17], [11.9, -1.1, 0.17]];
  const shaft = new THREE.CylinderGeometry(0.17, 0.175, 5.4, 40);
  const foot = new THREE.LatheGeometry([[0.3, 0], [0.3, 0.07], [0.25, 0.1], [0.27, 0.16], [0.22, 0.24], [0.18, 0.26], [0.18, 0.3]].map(([a, b]) => new V2(a, b)), 48);
  const collar = new THREE.CylinderGeometry(0.184, 0.184, 0.26, 48, 1, true), cloth = fretTexture(); cloth.repeat.set(9, 1);
  const wrap = new THREE.MeshStandardMaterial({ color: GOLD, map: cloth, alphaTest: 0.4, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 });
  for (const [x, z] of columns) {
    const c = mesh(shaft, lacquer, x, 2.7, z); c.castShadow = c.receiveShadow = true;
    mesh(foot, gold, x, 0, z); mesh(collar, wrap, x, 0.5, z); mesh(collar, wrap, x, 4.4, z);
  }

  // ---- zone suns: a red moon with a brush character
  const suns = [];
  function sun(x, y, r, glyph, gx = 0) {
    const paint = canvasTexture(512, 512, (g) => {
      const q = g.createRadialGradient(256, 256, 20, 256, 256, 256);
      q.addColorStop(0, '#c1201a'); q.addColorStop(0.7, '#8d0f0c'); q.addColorStop(1, '#4a0706');
      g.fillStyle = q; g.fillRect(0, 0, 512, 512);
      if (document.fonts.check('300px "Ma Shan Zheng"', glyph)) {
        g.font = '360px "Ma Shan Zheng"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f0c566'; g.fillText(glyph, 256 + gx, 268);
      }
    });
    const m = glowing(new THREE.MeshBasicMaterial({ map: paint, toneMapped: false }), 0.08, 0.66);
    mesh(new THREE.CircleGeometry(r, 96), m, x, y, -2.27);
    mesh(new THREE.TorusGeometry(r, 0.03, 14, 128), gold, x, y, -2.25);
    mesh(new THREE.TorusGeometry(r + 0.075, 0.012, 8, 128), hot, x, y, -2.27);
    const g = mesh(new THREE.PlaneGeometry(r * 4, r * 4), additive(0xd4261e, 0.4, halo), x, y, -2.29);
    suns.push(g);
  }

  // ---- lanterns
  const paper = canvasTexture(256, 128, (g) => {
    const v = g.createLinearGradient(0, 0, 0, 128);
    v.addColorStop(0, '#5c0806'); v.addColorStop(0.3, '#d62a1c'); v.addColorStop(0.55, '#ff7a3a'); v.addColorStop(0.8, '#d62a1c'); v.addColorStop(1, '#5c0806');
    g.fillStyle = v; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(70,4,2,.65)'; g.fillRect(i * 16, 0, 2.5, 128); }
  });
  const spots = [[-2.9, 3.35, 0.7], [2.9, 3.35, 0.7], [-3.7, 2.8, -0.9], [3.45, 2.75, -1.2], [-1.75, 3.8, 1.9], [1.75, 3.8, 1.9], [5.75, 2.75, -1.75], [5.95, 3.35, -0.9], [8.05, 3.3, -1.0], [10.55, 2.95, -1.7], [12.75, 3.0, -1.4], [15.9, 2.75, -1.6], [16.7, 3.3, -0.5]];
  const shade = glowing(new THREE.MeshBasicMaterial({ map: paper, toneMapped: false }), 0.45, 1.1);
  const bulb = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 2.5; return new V2(0.06 + 0.15 * Math.cos(a), 0.17 * Math.sin(a) / Math.sin(1.25)); }), 32);
  const cap = new THREE.CylinderGeometry(0.1, 0.1, 0.035, 24), cord = new THREE.CylinderGeometry(0.004, 0.004, 2, 6), tassel = new THREE.CylinderGeometry(0.012, 0.03, 0.2, 10);
  const inst = (geo, mat, dy, k = 1) => {
    const n = new THREE.InstancedMesh(geo, mat, spots.length * k), m = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => { for (let q = 0; q < k; q++) n.setMatrixAt(i * k + q, m.makeTranslation(x, y + (q ? -dy : dy), z)); });
    n.frustumCulled = false; scene.add(n); return n;
  };
  inst(bulb, shade, 0); inst(cap, gold, 0.18, 2); inst(cord, gold, 1.2); inst(tassel, lacquer, -0.3);
  const air = new THREE.BufferGeometry(); air.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
  const aura = new THREE.Points(air, new THREE.PointsMaterial({ map: halo, color: 0xff4a28, size: 1.5, opacity: 0.4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  aura.frustumCulled = false; scene.add(aura);

  // ---- embers rising
  const count = 150, seeds = new Float32Array(count * 4), place = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    place.set([(i % 3 ? Math.random() * 20 - 3 : Math.random() * 5 - 2.5), 0, Math.random() * 5 - 2.2], i * 3);
    seeds.set([Math.random(), 0.05 + Math.random() * 0.12, Math.random() * 6.3, 0.5 + Math.random()], i * 4);
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(place, 3)); eg.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const em = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, power: { value: 1 }, scale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 seed; uniform float uTime, scale; varying float a; void main(){ float t = fract(seed.x + uTime * seed.y * 0.35); vec3 p = position; p.y = t * 4.2; p.x += sin(uTime * 0.6 + seed.z + t * 5.0) * 0.22; p.z += cos(uTime * 0.5 + seed.z) * 0.12; a = sin(t * 3.14159) * (0.6 + 0.4 * sin(uTime * 5.0 + seed.z)); vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = scale * seed.w / max(0.4, -m.z); }',
    fragmentShader: 'uniform float power; varying float a; void main(){ float d = length(gl_PointCoord - 0.5); float g = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.36, 0.1) * g * g * a * power, 1.0); }',
  });
  const embers = new THREE.Points(eg, em); embers.frustumCulled = false; scene.add(embers);

  return {
    columns, sun,
    resize(px) { em.uniforms.scale.value = px * 0.03; },
    tick(t) { em.uniforms.uTime.value = t; },
    setMood(m) {
      for (const [mat, base, dark, lit] of parts) mat.color.copy(base).multiplyScalar(dark + (lit - dark) * m);
      ember.material.opacity = 0.95 - 0.35 * m; wordGlow.material.opacity = 0.02 + 0.2 * m; aura.material.opacity = 0.16 + 0.26 * m;
      for (const s of suns) s.material.opacity = 0.06 + 0.34 * m;
      em.uniforms.power.value = 1.5 - 0.5 * m;
      gate.visible = true; rim.visible = true;
    },
    edge,
  };
}
