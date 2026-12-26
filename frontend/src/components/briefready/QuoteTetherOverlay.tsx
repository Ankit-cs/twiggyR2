"use client";

import { useEffect, useState } from "react";

interface QuoteTetherOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeItemId: string | null;
}

interface TetherLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function QuoteTetherOverlay({
  containerRef,
  activeItemId,
}: QuoteTetherOverlayProps) {
  const [line, setLine] = useState<TetherLine | null>(null);

  useEffect(() => {
    if (!activeItemId || !containerRef.current) {
      setLine(null);
      return;
    }

    let rafId = 0;

    const measure = () => {
      const root = containerRef.current;
      if (!root) {
        setLine(null);
        return;
      }

      const sourceEl =
        root.querySelector<HTMLElement>(`[data-item-id="${activeItemId}"]`) ??
        Array.from(root.querySelectorAll<HTMLElement>("[data-anchor-ids]")).find((el) =>
          (el.dataset.anchorIds ?? "").split(",").includes(activeItemId)
        );
      const cardEl = root.querySelector<HTMLElement>(`[data-card-id="${activeItemId}"]`);

      if (!sourceEl || !cardEl) {
        setLine(null);
        return;
      }

      const rootRect = root.getBoundingClientRect();
      const srcRect = sourceEl.getBoundingClientRect();
      const dstRect = cardEl.getBoundingClientRect();

      setLine({
        x1: srcRect.right - rootRect.left,
        y1: srcRect.top + srcRect.height / 2 - rootRect.top,
        x2: dstRect.left - rootRect.left,
        y2: dstRect.top + dstRect.height / 2 - rootRect.top,
      });
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    scheduleMeasure();
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
    };
  }, [activeItemId, containerRef]);

  if (!line) return null;

  const dx = Math.max(40, Math.abs(line.x2 - line.x1) * 0.45);
  const path = `M ${line.x1} ${line.y1} C ${line.x1 + dx} ${line.y1}, ${line.x2 - dx} ${line.y2}, ${line.x2} ${line.y2}`;

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 hidden lg:block h-full w-full overflow-visible"
    >
      <path
        d={path}
        fill="none"
        stroke="#2F6BFF"
        strokeWidth="2"
        strokeDasharray="5 5"
        strokeOpacity="0.85"
      />
      <circle cx={line.x1} cy={line.y1} r="4" fill="#2F6BFF" />
      <circle cx={line.x2} cy={line.y2} r="4" fill="#22C55E" />
    </svg>
  );
}
