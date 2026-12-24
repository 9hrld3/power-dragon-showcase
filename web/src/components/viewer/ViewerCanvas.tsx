"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useState } from "react";
import { NeutralToneMapping, type Object3D } from "three";
import { disposeModel, loadModel } from "./load-model";
import { OrbitRig, type InitialCamera } from "./OrbitRig";
import { countTriangles, fitModel, ProductModel, type ModelFit } from "./ProductModel";
import { Stage } from "./Stage";

export interface ViewerMetrics {
  bytes: number;
  loadMs: number;
  triangles: number;
}

export type ViewerFailure = "webgl" | "load" | "timeout" | "interrupted";

/** Give up when the download makes no progress for this long. */
const STALL_TIMEOUT_MS = 20_000;

interface ViewerCanvasProps {
  modelUrl: string;
  alt: string;
  autoRotate: boolean;
  initialCamera: InitialCamera;
  /** Receives null when the total size is unknown. */
  onProgress: (ratio: number | null) => void;
  onReady: (metrics: ViewerMetrics) => void;
  onError: (failure: ViewerFailure) => void;
}

interface ModelState {
  scene: Object3D;
  fit: ModelFit;
  bytes: number;
  startedAt: number;
}

export default function ViewerCanvas(props: ViewerCanvasProps) {
  const { modelUrl, alt, autoRotate, initialCamera, onProgress, onReady, onError } = props;
  const [model, setModel] = useState<ModelState | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const startedAt = performance.now();
    let scene: Object3D | undefined;
    let stallTimer = 0;
    let stalled = false;

    const watchForStall = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        stalled = true;
        controller.abort();
        onError("timeout");
      }, STALL_TIMEOUT_MS);
    };
    watchForStall();

    loadModel(modelUrl, controller.signal, (ratio) => {
      watchForStall();
      onProgress(ratio);
    })
      .then((loaded) => {
        scene = loaded.scene;
        setModel({ scene, fit: fitModel(scene), bytes: loaded.bytes, startedAt });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted && !stalled) return;
        if (!stalled) {
          console.warn("3D model could not be loaded", error);
          onError("load");
        }
      })
      .finally(() => window.clearTimeout(stallTimer));

    return () => {
      window.clearTimeout(stallTimer);
      controller.abort();
      if (scene) disposeModel(scene);
      setModel(null);
    };
  }, [modelUrl, onProgress, onError]);

  const handleVisible = useCallback(() => {
    if (!model) return;
    onReady({
      bytes: model.bytes,
      loadMs: performance.now() - model.startedAt,
      triangles: countTriangles(model.scene),
    });
  }, [model, onReady]);

  return (
    <Canvas
      role="img"
      aria-label={alt}
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: 30, near: 0.05, far: 30 }}
      gl={{ antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}
    >
      <ContextLossGuard onLost={onError} />
      {model && (
        <>
          <Stage floorY={-model.fit.halfSize.y} />
          <ProductModel scene={model.scene} fit={model.fit} onVisible={handleVisible} />
          <OrbitRig fit={model.fit} initialCamera={initialCamera} autoRotate={autoRotate} />
        </>
      )}
    </Canvas>
  );
}

/** Phones drop the GPU context under memory pressure: fall back to the poster. */
function ContextLossGuard({ onLost }: { onLost: (failure: ViewerFailure) => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const handleLost = () => onLost("interrupted");
    canvas.addEventListener("webglcontextlost", handleLost);
    return () => canvas.removeEventListener("webglcontextlost", handleLost);
  }, [canvas, onLost]);
  return null;
}
