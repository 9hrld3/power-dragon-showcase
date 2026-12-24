// The lifter: moves the mannequin between standing (k = 0) and the bottom of a squat (k = 1).
// Poses are solved once per key on the CPU and blended while moving. Math runs in Blender axes (Z up).
import * as THREE from 'three';

const Q = THREE.Quaternion, V3 = THREE.Vector3;
const HIP = new V3(0.105, 0.030, 0.930), KNEE = new V3(0.200, -0.045, 0.500), ANKLE = new V3(0.208, 0.045, 0.090);
const CORE = new V3(0, 0.03, 0.93), NECK = new V3(0, 0.03, 1.5), GRIP = new V3(0, 0.16, 1.44);
const X = new V3(1, 0, 0), REST = new Q();
const KEYS = 8;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function solve(k) {
  const core = new V3(0, 0.030 + 0.135 * k, 0.930 - 0.460 * k), lean = THREE.MathUtils.degToRad(35) * k;
  const hip = new V3(0.105, core.y, core.z), knee = KNEE.clone();
  if (k > 0) {
    const shin = KNEE.distanceTo(ANKLE), thigh = HIP.distanceTo(KNEE);
    const w = hip.clone().sub(ANKLE), d = w.length(); w.divideScalar(d);
    const a = (shin * shin - thigh * thigh + d * d) / (2 * d), h = Math.sqrt(Math.max(shin * shin - a * a, 0));
    const pole = new V3(0.62 * k + 0.05, -1, 0);
    pole.addScaledVector(w, -pole.dot(w)).normalize();
    knee.copy(ANKLE).addScaledVector(w, a).addScaledVector(pole, h);
  }
  const between = (a0, a1, b0, b1) => new Q().setFromUnitVectors(a1.clone().sub(a0).normalize(), b1.clone().sub(b0).normalize());
  return {
    core, hip, knee,
    torso: new Q().setFromAxisAngle(X, lean),
    head: new Q().setFromAxisAngle(X, lean - THREE.MathUtils.degToRad(24) * k),
    shin: between(ANKLE, KNEE, ANKLE, knee), thigh: between(KNEE, HIP, knee, hip),
  };
}

const q = new Q(), p = new V3(), n = new V3(), lp = new V3(), ln = new V3(), rp = new V3(), rn = new V3(), neck = new V3();
function around(pivot, to, rot, point, normal, outP, outN) {
  outP.copy(point).sub(pivot).applyQuaternion(rot).add(to);
  outN.copy(normal).applyQuaternion(rot);
}
function leg(s, point, normal, outP, outN) {
  const z = point.z;
  if (z >= 0.7) { q.slerpQuaternions(s.thigh, s.torso, smooth((z - 0.8) / 0.26)); around(HIP, s.hip, q, point, normal, outP, outN); }
  else if (z >= 0.29) { q.slerpQuaternions(s.shin, s.thigh, smooth((z - KNEE.z + 0.12 * (point.y - KNEE.y) + 0.085) / 0.17)); around(KNEE, s.knee, q, point, normal, outP, outN); }
  else { q.slerpQuaternions(REST, s.shin, smooth((z - 0.075) / 0.1)); around(ANKLE, ANKLE, q, point, normal, outP, outN); }
}
const mp = new V3(), mn = new V3();
function deform(s, point, normal) { // in place
  const side = smooth((point.x + 0.045) / 0.09), up = smooth((point.z - 1.0) / 0.06);
  const hw = Math.abs(point.x) < 0.14 ? smooth((point.z - 1.47) / 0.1) : 0;
  if (hw > 0) {
    around(CORE, s.core, s.torso, NECK, normal, neck, ln);
    q.slerpQuaternions(s.torso, s.head, hw);
    around(NECK, neck, q, point.clone(), normal.clone(), point, normal);
    return;
  }
  lp.set(0, 0, 0); ln.set(0, 0, 0);
  if (up < 1) {
    if (side > 0) leg(s, point, normal, lp, ln);
    if (side < 1) {
      mp.set(-point.x, point.y, point.z); mn.set(-normal.x, normal.y, normal.z);
      leg(s, mp, mn, rp, rn); rp.x *= -1; rn.x *= -1;
      lp.lerp(rp, 1 - side); ln.lerp(rn, 1 - side);
    }
  }
  if (up > 0) { around(CORE, s.core, s.torso, point, normal, rp, rn); lp.lerp(rp, up); ln.lerp(rn, up); }
  point.copy(lp); normal.copy(ln).normalize();
}

/** root: the loaded mannequin. disc, collar: product models used to load the bar. */
export function buildLifter(root, { disc, collar }) {
  const parts = [];
  const solved = Array.from({ length: KEYS }, (_, i) => solve(i / (KEYS - 1)));
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.includes('mannequin_bar') || o.parent.name.includes('mannequin_bar')) { o.visible = false; return; }
    o.geometry = o.geometry.clone(); // the garments on the pedestals keep the original
    const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, count = P.count;
    const keys = solved.map((s) => {
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        p.set(P.getX(i), -P.getZ(i), P.getY(i)); n.set(N.getX(i), -N.getZ(i), N.getY(i));
        deform(s, p, n);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.z; pos[i * 3 + 2] = -p.y;
        nor[i * 3] = n.x; nor[i * 3 + 1] = n.z; nor[i * 3 + 2] = -n.y;
      }
      return { pos, nor };
    });
    const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    o.geometry.setAttribute('position', pos); o.geometry.setAttribute('normal', nor);
    o.frustumCulled = false;
    parts.push({ keys, pos, nor });
  });

  // Loaded bar. It bends with the weight; plates follow the curve.
  const bar = new THREE.Group();
  bar.name = 'loaded_bar';
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9abb0, metalness: 1, roughness: 0.27 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8e1512, roughness: 0.42 });
  const bent = [];
  const tube = (from, to, radius, segments) => {
    const g = new THREE.CylinderGeometry(radius, radius, to - from, 24, segments).rotateZ(Math.PI / 2).translate((from + to) / 2, 0, 0);
    const m = new THREE.Mesh(g, steel); m.castShadow = true; m.frustumCulled = false;
    bar.add(m); bent.push({ g, base: g.attributes.position.array.slice() });
  };
  tube(-0.66, 0.66, 0.0145, 44);
  const riders = [];
  const ride = (object, x, axis, flip) => {
    const c = object.clone(true); c.position.set(0, -axis, 0);
    const turn = new THREE.Group(); turn.add(c); if (flip) turn.rotation.y = Math.PI;
    const g = new THREE.Group(); g.add(turn); bar.add(g); riders.push({ g, x });
    return c;
  };
  for (const s of [-1, 1]) {
    tube(...(s > 0 ? [0.655, 0.684] : [-0.684, -0.655]), 0.04, 1);
    tube(...(s > 0 ? [0.684, 1.1] : [-1.1, -0.684]), 0.025, 12);
    [0.7, 0.731, 0.762, 0.793].forEach((x, i) => {
      const c = ride(disc, s * x, 0.225, s < 0);
      if (i % 2 === 0) c.traverse((o) => { if (o.isMesh && /paint|label/.test(o.material.name)) o.material = red; });
    });
    ride(collar, s * 0.823, 0.04958, s < 0);
  }
  bar.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  root.parent.add(bar);

  const sag = (x, b) => -b * Math.max(Math.abs(x) - 0.3, 0) ** 1.6;
  const grip = new V3(), g0 = new V3();
  let last = -1;
  return {
    bar,
    /** Returns true when the figure changed. */
    pose(k) {
      k = Math.min(1, Math.max(0, k));
      if (Math.abs(k - last) < 0.0005) return false;
      last = k;
      const f = k * (KEYS - 1), i = Math.min(KEYS - 2, Math.floor(f)), t = f - i;
      for (const part of parts) {
        const a = part.keys[i], b = part.keys[i + 1], out = part.pos.array, nout = part.nor.array;
        for (let j = 0; j < out.length; j++) { out[j] = a.pos[j] + (b.pos[j] - a.pos[j]) * t; nout[j] = a.nor[j] + (b.nor[j] - a.nor[j]) * t; }
        part.pos.needsUpdate = part.nor.needsUpdate = true;
      }
      const at = (s) => g0.copy(GRIP).sub(CORE).applyQuaternion(s.torso).add(s.core).clone();
      grip.lerpVectors(at(solved[i]), at(solved[i + 1]), t);
      bar.position.set(0, grip.z, -grip.y);
      const bend = 0.065 + 0.055 * Math.sin(Math.min(1, k * 1.15) * Math.PI / 2);
      for (const { g, base } of bent) {
        const arr = g.attributes.position.array;
        for (let j = 0; j < arr.length; j += 3) arr[j + 1] = base[j + 1] + sag(base[j], bend);
        g.attributes.position.needsUpdate = true;
      }
      for (const { g, x } of riders) {
        g.position.set(x, sag(x, bend), 0);
        g.rotation.z = Math.atan2(sag(x + 0.01, bend) - sag(x - 0.01, bend), 0.02);
      }
      return true;
    },
  };
}
