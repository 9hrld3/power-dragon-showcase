import { isDemo } from "@/lib/site-mode";
import styles from "./demo-banner.module.css";

export function DemoBanner({ text }: { text: string }) {
  return isDemo ? <p className={styles.banner}>{text}</p> : null;
}
