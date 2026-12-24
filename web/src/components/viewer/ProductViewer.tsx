"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMessages } from "@/content/MessagesProvider";
import { prefersSavingData, supportsWebGL } from "@/lib/device-capabilities";
import type { InitialCamera } from "./OrbitRig";
import { PosterFallback } from "./PosterFallback";
import styles from "./viewer.module.css";
import type { ViewerFailure, ViewerMetrics } from "./ViewerCanvas";
import { ViewerErrorBoundary } from "./ViewerErrorBoundary";

const ViewerCanvas = dynamic(() => import("./ViewerCanvas"), { ssr: false });

const DEFAULT_CAMERA: InitialCamera = { azimuth: 30, elevation: 15 };

type ViewerState =
  | { status: "idle"; saveData?: boolean }
  | { status: "loading"; percent: number | null }
  | { status: "ready" }
  | { status: "error"; failure: ViewerFailure };

export interface ProductViewerProps {
  modelUrl: string;
  posterUrl: string;
  alt: string;
  autoRotate?: boolean;
  initialCamera?: InitialCamera;
  onReady?: (metrics: ViewerMetrics) => void;
}

/** Mount with `key={modelUrl}` when the model can change. */
export function ProductViewer({
  modelUrl,
  posterUrl,
  alt,
  autoRotate = false,
  initialCamera = DEFAULT_CAMERA,
  onReady,
}: ProductViewerProps) {
  const text = useMessages().viewer;
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ViewerState>({ status: "idle" });

  const open = useCallback(() => {
    setState(supportsWebGL() ? { status: "loading", percent: null } : { status: "error", failure: "webgl" });
  }, []);

  // Opens by itself once, when scrolled into view, unless the user saves data.
  useEffect(() => {
    if (!container.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        if (prefersSavingData()) {
          setState((current) => (current.status === "idle" ? { status: "idle", saveData: true } : current));
        } else {
          setState((current) => {
            if (current.status !== "idle") return current;
            return supportsWebGL() ? { status: "loading", percent: null } : { status: "error", failure: "webgl" };
          });
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  const handleProgress = useCallback((ratio: number | null) => {
    const percent = ratio === null ? null : Math.round(ratio * 100);
    setState((current) =>
      current.status === "loading" && current.percent !== percent ? { status: "loading", percent } : current,
    );
  }, []);

  const handleReady = useCallback(
    (metrics: ViewerMetrics) => {
      setState({ status: "ready" });
      onReady?.(metrics);
    },
    [onReady],
  );

  const handleError = useCallback((failure: ViewerFailure) => setState({ status: "error", failure }), []);
  const handleCrash = useCallback(() => handleError("load"), [handleError]);

  const showCanvas = state.status === "loading" || state.status === "ready";
  const message =
    state.status === "error"
      ? text.errors[state.failure]
      : state.status === "idle" && state.saveData
        ? text.saveData
        : null;

  return (
    <div className={styles.viewer}>
      <div ref={container} className={styles.frame} aria-busy={state.status === "loading"}>
        {showCanvas && (
          <div className={styles.canvas}>
            <ViewerErrorBoundary onError={handleCrash}>
              <ViewerCanvas
                modelUrl={modelUrl}
                alt={alt}
                autoRotate={autoRotate}
                initialCamera={initialCamera}
                onProgress={handleProgress}
                onReady={handleReady}
                onError={handleError}
              />
            </ViewerErrorBoundary>
          </div>
        )}
        {state.status !== "ready" && <PosterFallback src={posterUrl} alt={alt} />}
        {state.status === "loading" && (
          <div className={styles.progress}>
            <span>
              {text.loading}
              {state.percent !== null && ` · ${state.percent} %`}
            </span>
            <progress aria-label={text.loading} max={100} value={state.percent ?? undefined} />
          </div>
        )}
      </div>
      <p className={styles.message} role="status">
        {message}
      </p>
      {showCanvas ? (
        <button type="button" className={styles.button} onClick={() => setState({ status: "idle" })}>
          {text.close}
        </button>
      ) : (
        <button type="button" className={styles.button} onClick={open}>
          {state.status === "error" ? text.retry : text.open}
        </button>
      )}
    </div>
  );
}
