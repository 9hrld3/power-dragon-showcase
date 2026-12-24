import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ComponentRef } from "react";
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { MODEL_RADIUS, type ModelFit } from "./ProductModel";

export interface InitialCamera {
  /** Degrees around the vertical axis; 0 looks at the front of the model. */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** Above 1 starts closer than the full fit; for wide models such as a bar. */
  zoom?: number;
}

const FIT_MARGIN = 1.12;
const MAX_ZOOM_OUT = 1.35;
/** Gap kept between the camera and the bounding box when fully zoomed in. */
const SURFACE_GAP = 0.45;

const direction = new Vector3();

/** Distance from the center of the box to its surface along a unit direction. */
function boxExitDistance(dir: Vector3, half: Vector3): number {
  return Math.min(
    half.x / Math.max(Math.abs(dir.x), 1e-6),
    half.y / Math.max(Math.abs(dir.y), 1e-6),
    half.z / Math.max(Math.abs(dir.z), 1e-6),
  );
}

interface OrbitRigProps {
  fit: ModelFit;
  initialCamera: InitialCamera;
  autoRotate: boolean;
}

export function OrbitRig({ fit, initialCamera, autoRotate }: OrbitRigProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const { azimuth, elevation, zoom = 1 } = initialCamera;

  const verticalHalfFov = MathUtils.degToRad((camera as PerspectiveCamera).fov / 2);
  const halfFov = Math.min(verticalHalfFov, Math.atan(Math.tan(verticalHalfFov) * aspect));
  const fitDistance = (MODEL_RADIUS / Math.sin(halfFov)) * FIT_MARGIN;

  useLayoutEffect(() => {
    camera.position.setFromSphericalCoords(
      fitDistance / zoom,
      MathUtils.degToRad(90 - elevation),
      MathUtils.degToRad(azimuth),
    );
    camera.lookAt(0, 0, 0);
    controls.current?.update();
    invalidate();
  }, [camera, fitDistance, azimuth, elevation, zoom, invalidate]);

  // Runs before the controls update (priority -1), so the zoom limit follows
  // the silhouette: close enough to see a seam, never through the surface.
  useFrame(() => {
    if (!controls.current) return;
    direction.copy(camera.position).normalize();
    controls.current.minDistance = boxExitDistance(direction, fit.halfSize) + SURFACE_GAP;
  }, -2);

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping
      maxDistance={fitDistance * MAX_ZOOM_OUT}
      minPolarAngle={MathUtils.degToRad(10)}
      maxPolarAngle={MathUtils.degToRad(100)}
      autoRotate={autoRotate}
      autoRotateSpeed={1.2}
    />
  );
}
