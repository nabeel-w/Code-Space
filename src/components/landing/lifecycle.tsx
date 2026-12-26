"use client";

import { Pause, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import dome from "@/assets/dome.webp";
import { Button } from "@/components/ui/button";
import type { createScene } from "./scene";

const STEPS = [
  {
    command: "run main.py",
    text: "You press Run. Your code, input and arguments are sent to the server.",
  },
  {
    command: "scan",
    text: "The threat engine reads the code first. If it looks hostile, it stops here.",
  },
  {
    command: "boot",
    text: "A new microVM starts from a prepared image, with every compiler installed.",
  },
  {
    command: "execute",
    text: "Your program runs as a user without privileges, in one folder, without a network.",
  },
  {
    command: "collect output",
    text: "You get the output, the errors, and the exit code or signal.",
  },
  {
    command: "destroy",
    text: "The whole microVM is deleted. The next run starts with a new one.",
  },
];
const STEP_MS = 3800;

/** Shows one run, step by step, as a 3D scene. A picture takes its place when that cannot run. */
export function Lifecycle() {
  const section = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene>>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    // Three.js is only loaded when the visitor gets close to it.
    const near = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        try {
          const [{ createScene }] = await Promise.all([import("./scene"), document.fonts.ready]);
          if (gone) return;
          scene.current = createScene(canvas.current!);
          setReady(true);
        } catch {
          // No WebGL. The picture stays.
        }
      },
      { rootMargin: "300px" },
    );
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    near.observe(section.current!);
    seen.observe(section.current!);
    return () => {
      gone = true;
      near.disconnect();
      seen.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.setRunning(ready && visible), [ready, visible]);
  useEffect(() => scene.current?.setStep(step), [ready, step]);
  useEffect(() => {
    if (!ready || !visible || !playing) return;
    const timer = setTimeout(() => setStep((step + 1) % STEPS.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [ready, visible, playing, step]);

  return (
    <div ref={section} className="grid items-center gap-4 lg:grid-cols-[3fr_2fr] lg:gap-8">
      <div className="z-10 aspect-[4/3] w-full bg-background max-lg:sticky max-lg:top-14 sm:aspect-[16/10] lg:relative">
        {!ready && (
          <Image
            src={dome}
            alt=""
            sizes="(min-width: 1024px) 60vw, 100vw"
            className="absolute inset-0 size-full object-contain mix-blend-lighten"
          />
        )}
        <canvas
          ref={canvas}
          role="img"
          aria-label="A small computer appears under a glass dome, runs a program, hands over the output, and dissolves."
          className={`absolute inset-0 size-full font-mono transition-opacity duration-700 ${
            ready ? "opacity-100" : "opacity-0"
          }`}
        />
        {ready && (
          <Button
            variant="outline"
            size="sm"
            className="absolute right-0 bottom-0"
            onClick={() => setPlaying(!playing)}
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
            {playing ? "Pause" : "Play"}
          </Button>
        )}
      </div>
      <ol className="flex flex-col">
        {STEPS.map(({ command, text }, index) => {
          const active = ready && index === step;
          return (
            <li key={command}>
              <button
                type="button"
                disabled={!ready}
                aria-current={active ? "step" : undefined}
                onClick={() => {
                  setStep(index);
                  setPlaying(false);
                }}
                className={`w-full border-l-2 py-2.5 pl-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "border-primary bg-primary/5"
                    : "border-border enabled:hover:border-input"
                }`}
              >
                <span className="block font-mono font-medium">
                  <span className="text-primary" aria-hidden>
                    ${" "}
                  </span>
                  {command}
                </span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
