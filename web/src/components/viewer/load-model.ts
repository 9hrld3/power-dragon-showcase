import { Material, Mesh, Texture, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export interface LoadedModel {
  scene: Object3D;
  bytes: number;
}

/**
 * Uses the loader and Meshopt decoder bundled with three, so nothing is
 * requested from a CDN. Aborting the signal cancels the download.
 */
export async function loadModel(
  url: string,
  signal: AbortSignal,
  onProgress: (ratio: number | null) => void,
): Promise<LoadedModel> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`Model request failed: ${response.status}`);

  // Missing when the server compresses the response: progress is then unknown.
  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.byteLength;
    onProgress(total ? Math.min(bytes / total, 1) : null);
  }

  const buffer = await new Blob(chunks).arrayBuffer();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(buffer, url.slice(0, url.lastIndexOf("/") + 1));
  if (signal.aborted) {
    disposeModel(scene);
    signal.throwIfAborted();
  }
  return { scene, bytes };
}

export function disposeModel(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
