"use client";

import { useEffect, useRef } from "react";

/** Plays by itself only for people who have not turned animations off. */
export function TourVideo({ label, className }: { label: string; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    video.current?.play().catch(() => undefined); // the poster stays when autoplay is blocked
  }, []);

  return (
    <video
      ref={video}
      className={className}
      src="/case/showroom.mp4"
      poster="/case/showroom-still.webp"
      aria-label={label}
      width={800}
      height={500}
      muted
      loop
      playsInline
      controls
      preload="metadata"
    />
  );
}
