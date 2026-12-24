import Image from "next/image";
import styles from "./viewer.module.css";

export function PosterFallback({ src, alt }: { src: string; alt: string }) {
  return <Image className={styles.poster} src={src} alt={alt} fill unoptimized loading="eager" />;
}
