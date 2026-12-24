import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Color } from "three";

interface StudioLight {
  /** Meters from the product, converted from Blender (x, y, z) to (x, z, -y). */
  position: [number, number, number];
  size: number;
  watts: number;
  color: Color;
}

/**
 * Same area lights as the current knee sleeve render (stage section of
 * assets/blender/scripts/pd_a_knee_sleeve.py), so the fabric can be compared
 * with Blender. Order: key, rim, fill, top. Keep both in sync.
 */
const STUDIO_LIGHTS: StudioLight[] = [
  { position: [1.8, 2.4, 2.2], size: 2.2, watts: 150, color: new Color(1, 0.97, 0.93) },
  { position: [-2.6, 1.2, -1.8], size: 1.2, watts: 165, color: new Color(1, 0.96, 0.91) },
  { position: [-1.2, 0.8, 2.8], size: 2, watts: 42, color: new Color(0.93, 0.96, 1) },
  { position: [0, 1.735, -0.35], size: 1, watts: 12, color: new Color(1, 1, 1) },
];
const WORLD_COLOR = new Color(0.012, 0.012, 0.014);

/** Radiance of a one-sided Lambertian square emitter. */
const radiance = ({ watts, size }: StudioLight) => watts / (Math.PI * size * size);

/**
 * Provisional replacement for a studio HDRI. When it exists,
 * use <Environment files="/hdri/<name>.hdr" />. Never use drei presets (CDN).
 */
export function Stage({ floorY }: { floorY: number }) {
  return (
    <>
      <color attach="background" args={["#1b1c1e"]} />
      <Environment resolution={256} frames={1}>
        <primitive attach="background" object={WORLD_COLOR} />
        {STUDIO_LIGHTS.map((light) => (
          <Lightformer
            key={light.position.join()}
            form="rect"
            position={light.position}
            scale={light.size}
            color={light.color}
            intensity={radiance(light)}
            target={[0, 0, 0]}
          />
        ))}
      </Environment>
      <ContactShadows position={[0, floorY, 0]} scale={4} far={1.5} blur={2.4} opacity={0.6} resolution={256} frames={1} />
    </>
  );
}
