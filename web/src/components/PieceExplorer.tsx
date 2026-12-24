"use client";

import { useState } from "react";
import { useMessages } from "@/content/MessagesProvider";
import { PIECES } from "@/content/showcase";
import styles from "./piece-explorer.module.css";
import { ProductViewer } from "./viewer/ProductViewer";
import type { ViewerMetrics } from "./viewer/ViewerCanvas";

export function PieceExplorer() {
  const { lang, pieces: text } = useMessages();
  const whole = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  const [index, setIndex] = useState(0);
  const [metrics, setMetrics] = useState<ViewerMetrics | null>(null);
  const piece = PIECES[index] ?? PIECES[0];

  return (
    <div className={styles.explorer}>
      <div className={styles.panel}>
        <div className={styles.choices} role="group" aria-label={text.choose}>
          {PIECES.map((item, position) => (
            <button
              key={item.slug}
              type="button"
              aria-pressed={position === index}
              onClick={() => {
                if (position === index) return;
                setIndex(position);
                setMetrics(null);
              }}
            >
              {text.items[item.slug].name}
            </button>
          ))}
        </div>
        <p>{text.items[piece.slug].note}</p>
        <dl className={styles.metrics}>
          <div>
            <dt>{text.weight}</dt>
            <dd>{metrics ? `${whole.format(metrics.bytes / 1024)} KB` : text.pending}</dd>
          </div>
          <div>
            <dt>{text.triangles}</dt>
            <dd>{metrics ? whole.format(metrics.triangles) : text.pending}</dd>
          </div>
        </dl>
        <p className={styles.provisional}>{text.provisional}</p>
      </div>
      <ProductViewer
        key={piece.slug}
        modelUrl={`/models/${piece.slug}.glb`}
        posterUrl={`/posters/${piece.slug}.webp`}
        alt={text.items[piece.slug].alt}
        initialCamera={piece.camera}
        onReady={setMetrics}
      />
    </div>
  );
}
