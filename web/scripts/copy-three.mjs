// Copies the three.js modules used by the showroom into public/, so the page needs no CDN.
import { cp, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const three = path.join(root, "node_modules", "three");
const target = path.join(root, "public", "showroom", "vendor");
const queue = [
  "build/three.module.js",
  "examples/jsm/loaders/GLTFLoader.js",
  "examples/jsm/geometries/RoundedBoxGeometry.js",
  "examples/jsm/objects/Reflector.js",
  "examples/jsm/utils/BufferGeometryUtils.js",
];
const seen = new Set();

while (queue.length > 0) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  const code = await readFile(path.join(three, file), "utf8");
  for (const [, relative] of code.matchAll(/from\s*["'](\.{1,2}\/[^"']+)["']/g)) {
    queue.push(path.posix.join(path.posix.dirname(file), relative));
  }
  await mkdir(path.dirname(path.join(target, file)), { recursive: true });
  await cp(path.join(three, file), path.join(target, file));
}
await cp(path.join(three, "LICENSE"), path.join(target, "LICENSE"));
