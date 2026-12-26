"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";

const MIN = 25;
const MAX = 75;
const clamp = (value: number) => Math.min(MAX, Math.max(MIN, value));

/** Two panes side by side with a movable divider. On small screens, only one is shown. */
export function Split({
  left,
  right,
  visible,
}: {
  left: ReactNode;
  right: ReactNode;
  visible: "left" | "right" | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [share, setShare] = useState(55);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      ref={container}
      className="grid min-h-0 min-w-0 flex-1 md:grid-cols-[minmax(0,var(--share))_7px_minmax(0,1fr)]"
      style={{ "--share": `${share}%` } as CSSProperties}
    >
      <div className={`min-h-0 min-w-0 md:block ${visible === "left" ? "" : "hidden"}`}>{left}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the panes"
        aria-valuenow={Math.round(share)}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        tabIndex={0}
        className="group relative hidden cursor-col-resize touch-none outline-none md:block"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
        }}
        onPointerMove={(event) => {
          if (!dragging) return;
          const { left: start, width } = container.current!.getBoundingClientRect();
          setShare(clamp(((event.clientX - start) / width) * 100));
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") setShare(clamp(share - 2));
          if (event.key === "ArrowRight") setShare(clamp(share + 2));
        }}
      >
        <div
          className={`mx-auto h-full w-px transition-colors group-hover:bg-primary group-focus-visible:bg-primary ${
            dragging ? "bg-primary" : "bg-border"
          }`}
        />
      </div>
      <div
        // Frames would swallow the pointer while the divider is being dragged.
        className={`min-h-0 min-w-0 md:block ${visible === "right" ? "" : "hidden"} ${
          dragging ? "pointer-events-none select-none" : ""
        }`}
      >
        {right}
      </div>
    </div>
  );
}
