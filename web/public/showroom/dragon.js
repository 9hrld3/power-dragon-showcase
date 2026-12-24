// The dragon: its body crosses the whole store, coiled around the lacquer columns.
// The head is the logo emblem; colors are taken from it (jade, cream, fire).
import * as THREE from 'three';

const V3 = THREE.Vector3;
const clock = { value: 0 };

/** Breathing: every part of the dragon moves with the same wave. */
function breathe(material) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition.y += sin(mvPosition.x * 1.3 - uTime * 1.1) * 0.032;
        mvPosition.z += cos(mvPosition.x * 0.9 - uTime * 0.8) * 0.02;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return material;
}

function skin(anisotropy) {
  const W = 512, H = 1024, color = document.createElement('canvas'), bump = document.createElement('canvas');
  color.width = bump.width = W; color.height = bump.height = H;
  const c = color.getContext('2d'), b = bump.getContext('2d');
  const belly = 0.15 * H, cols = 4, rows = 13, w = W / cols, h = (H - 2 * belly) / rows;
  c.fillStyle = '#06241f'; c.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  // Scales overlap toward the tail: paint from the tail side back.
  for (let i = cols * 2 + 1; i >= -2; i--) for (let j = -1; j <= rows; j++) {
    const x = (i * w) / 2, y = belly + (j + (i % 2 ? 0.5 : 0)) * h + h / 2, spine = Math.abs(y / H - 0.5) * 2;
    const path = (g, k) => { g.beginPath(); g.ellipse(x, y, w * 0.62 * k, h * 0.56 * k, 0, 0, 7); };
    const g = c.createRadialGradient(x - w * 0.2, y, 2, x, y, w * 0.62);
    g.addColorStop(0, spine < 0.35 ? '#0c4a3c' : '#1d8a6c'); g.addColorStop(0.72, spine < 0.35 ? '#0f5f4b' : '#38b288'); g.addColorStop(1, '#0a3a30');
    c.fillStyle = g; path(c, 1); c.fill();
    c.strokeStyle = '#d9ae55'; c.lineWidth = 3.4; path(c, 0.95); c.stroke();
    const d = b.createRadialGradient(x - w * 0.15, y, 2, x, y, w * 0.62);
    d.addColorStop(0, '#666'); d.addColorStop(0.8, '#fff'); d.addColorStop(1, '#222');
    b.fillStyle = d; path(b, 1); b.fill();
  }
  for (const [y0, y1] of [[0, belly], [H - belly, H]]) {
    const n = 5, s = W / n;
    for (let i = 0; i < n; i++) {
      const g = c.createLinearGradient(i * s, 0, (i + 1) * s, 0);
      g.addColorStop(0, '#6d4a1c'); g.addColorStop(0.18, '#c99a4c'); g.addColorStop(0.6, '#f3dc97'); g.addColorStop(1, '#b98a40');
      c.fillStyle = g; c.fillRect(i * s, y0, s, y1 - y0);
      const d = b.createLinearGradient(i * s, 0, (i + 1) * s, 0);
      d.addColorStop(0, '#000'); d.addColorStop(0.5, '#fff'); d.addColorStop(1, '#888');
      b.fillStyle = d; b.fillRect(i * s, y0, s, y1 - y0);
    }
  }
  return [color, bump].map((cv, i) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy;
    if (!i) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/** columns: [x, z, column radius] from left to right. */
export function buildDragon(scene, columns) {
  const pts = [];
  const add = (...list) => list.forEach((p) => pts.push(new V3(...p)));
  // Climb around a column: comes in from the left, passes in front, leaves to the right.
  const coil = (n, y0, y1, turns) => {
    const [cx, cz, r] = columns[n], R = r + 0.215, steps = Math.round(turns * 9), a0 = Math.PI / 2 + 0.6, span = Math.PI * 2 * turns + 1.2;
    for (let i = 0; i <= steps; i++) { const t = i / steps, a = a0 - t * span; add([cx + Math.cos(a) * R, y0 + (y1 - y0) * t, cz + Math.sin(a) * R]); }
  };
  add([-6.5, 4.9, -1.9], [-4.6, 3.9, -1.5], [-3.1, 3.7, -1.5]);
  coil(0, 3.5, 1.35, 1);
  add([-0.85, 0.95, -1.95], [0, 0.82, -2.0], [0.85, 0.95, -1.95]);
  coil(1, 1.35, 3.5, 1);
  add([3.3, 3.45, -1.6], [4.5, 3.0, -1.95], [5.7, 3.1, -1.7]);
  coil(2, 3.0, 1.7, 1);
  add([7.95, 1.9, -1.85], [8.7, 2.75, -2.0], [9.7, 3.0, -2.0], [10.8, 2.8, -1.7]);
  coil(3, 2.5, 3.6, 1);
  add([13.0, 3.65, -1.7], [14.2, 3.3, -1.95], [15.4, 3.5, -1.7], [16.3, 3.2, -1.2], [17.0, 3.5, -0.8]);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const length = curve.getLength(), N = Math.round(length * 26), M = 16;
  curve.arcLengthDivisions = N * 2; curve.updateArcLengths();
  const P = curve.getSpacedPoints(N), up = new V3(0, 1, 0);
  const frame = (i) => {
    const t = P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const n = up.clone().addScaledVector(t, -up.dot(t)).normalize();
    return { t, n, s: new V3().crossVectors(t, n) };
  };
  const thick = (i) => { const u = i / N, tail = Math.min(1, (1 - u) / 0.24); return 0.168 * (0.2 + 0.8 * Math.sin((tail * Math.PI) / 2)); };

  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const { n, s } = frame(i), r = thick(i);
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2 + Math.PI, c = Math.cos(a), d = Math.sin(a); // starts at the belly
      const v = n.clone().multiplyScalar(c * 1.08).addScaledVector(s, d), m = n.clone().multiplyScalar(c).addScaledVector(s, d);
      pos.push(P[i].x + v.x * r, P[i].y + v.y * r, P[i].z + v.z * r); nor.push(m.x, m.y, m.z);
      uv.push((i / N) * length / 0.42, j / M);
      if (i < N && j < M) { const q = i * (M + 1) + j; idx.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  body.setIndex(idx);
  const [map, bumpMap] = skin(8);
  const hide = breathe(new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 5, roughness: 0.32, metalness: 0.32, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
  const mesh = new THREE.Mesh(body, hide);
  mesh.frustumCulled = false; mesh.receiveShadow = true;

  // Fire: dorsal flames and the tail tuft share one instanced mesh.
  const f = new THREE.Shape();
  f.moveTo(-0.5, 0); f.bezierCurveTo(-0.35, 0.45, 0.1, 0.6, 0.75, 1); f.bezierCurveTo(0.45, 0.55, 0.5, 0.3, 0.5, 0); f.lineTo(-0.5, 0);
  const flame = new THREE.ExtrudeGeometry(f, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.05);
  const y = flame.attributes.position, tint = [], lo = new THREE.Color(0xa3160f), hi = new THREE.Color(0xff8a2c), k = new THREE.Color();
  for (let i = 0; i < y.count; i++) { k.lerpColors(lo, hi, Math.max(0, y.getY(i)) ** 1.4); tint.push(k.r, k.g, k.b); }
  flame.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const list = [], m4 = new THREE.Matrix4(), basis = new THREE.Matrix4();
  const step = Math.round(N / (length / 0.135));
  for (let i = step; i < N - 6; i += step) {
    const { t, n, s } = frame(i), r = thick(i), size = r * (list.length % 2 ? 0.95 : 1.25);
    basis.makeBasis(t, n, s); m4.copy(basis).setPosition(P[i].clone().addScaledVector(n, r * 0.98)); m4.scale(new V3(size, size, size)); list.push(m4.clone());
  }
  const end = frame(N);
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 2.0, dir = end.t.clone().multiplyScalar(Math.cos(a)).addScaledVector(end.n, Math.sin(a));
    const side = new V3().crossVectors(dir, end.s), size = 0.62 - Math.abs(a) * 0.24;
    basis.makeBasis(side, dir, end.s); m4.copy(basis).setPosition(P[N].clone().addScaledVector(end.t, -0.12)); m4.scale(new V3(size * 0.34, size, 0.14)); list.push(m4.clone());
  }
  const fire = new THREE.InstancedMesh(flame, breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15, emissive: 0x7a1408, emissiveIntensity: 0.55, envMapIntensity: 1.3 })), list.length);
  list.forEach((m, i) => fire.setMatrixAt(i, m)); fire.frustumCulled = false;
  scene.add(mesh, fire);
  return { tick(t) { clock.value = t; }, setMood(m) { fire.material.emissiveIntensity = 0.12 + 0.5 * m; } };
}
