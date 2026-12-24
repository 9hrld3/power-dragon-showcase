import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Box3, Mesh, Sphere, Vector3, type Object3D } from "three";

/** Radius, in scene units, that every model is normalized to. */
export const MODEL_RADIUS = 1;

export interface ModelFit {
  scale: number;
  offset: Vector3;
  /** Half size of the normalized bounding box, centered on the origin. */
  halfSize: Vector3;
}

export function fitModel(root: Object3D): ModelFit {
  const box = new Box3().setFromObject(root, true);
  const center = box.getCenter(new Vector3());
  const radius = box.getBoundingSphere(new Sphere()).radius || 1;
  const scale = MODEL_RADIUS / radius;
  return {
    scale,
    offset: center.multiplyScalar(-scale),
    halfSize: box.getSize(new Vector3()).multiplyScalar(scale / 2),
  };
}

export function countTriangles(root: Object3D): number {
  let triangles = 0;
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { index, attributes } = node.geometry;
    triangles += (index?.count ?? attributes.position?.count ?? 0) / 3;
  });
  return Math.round(triangles);
}

interface ProductModelProps {
  scene: Object3D;
  fit: ModelFit;
  onVisible: () => void;
}

export function ProductModel({ scene, fit, onVisible }: ProductModelProps) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());

  // Woven fabric turns to noise at grazing angles without anisotropic filtering.
  useMemo(() => {
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      for (const material of [node.material].flat()) {
        for (const map of [material.map, material.normalMap, material.roughnessMap]) {
          if (map) map.anisotropy = Math.min(8, maxAnisotropy);
        }
      }
    });
  }, [scene, maxAnisotropy]);

  useEffect(() => {
    // Two frames: the first one compiles shaders and uploads textures.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(onVisible);
    });
    return () => cancelAnimationFrame(frame);
  }, [scene, onVisible]);

  return (
    <group position={fit.offset} scale={fit.scale}>
      <primitive object={scene} />
    </group>
  );
}
