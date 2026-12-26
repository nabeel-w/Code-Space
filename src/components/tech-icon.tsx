import { File } from "lucide-react";
import {
  siC,
  siCplusplus,
  siCss,
  siGnubash,
  siGo,
  siJavascript,
  siJson,
  siNextdotjs,
  siOpenjdk,
  siPhp,
  siPython,
  siReact,
  siRuby,
  siRust,
  siSvg,
  siTanstack,
  siTypescript,
} from "simple-icons";
import { LANGUAGES } from "@/lib/languages";
import type { ProjectKind } from "@/lib/project";

/** A logo's outline and a color that is readable on the dark background. */
type Logo = [path: string, color: string];

const KINDS: Record<ProjectKind, Logo> = {
  javascript: [siJavascript.path, "#f7df1e"],
  typescript: [siTypescript.path, "#4b9ce8"],
  python: [siPython.path, "#5a9fd4"],
  c: [siC.path, "#a8b9cc"],
  cpp: [siCplusplus.path, "#4a9ede"],
  php: [siPhp.path, "#8f94d1"],
  go: [siGo.path, "#00add8"],
  rust: [siRust.path, "#e8956d"],
  java: [siOpenjdk.path, "#f0943c"],
  ruby: [siRuby.path, "#ee5a50"],
  bash: [siGnubash.path, "#5fc93a"],
  react: [siReact.path, "#61dafb"],
  tanstack: [siTanstack.path, "#ece8d1"],
  nextjs: [siNextdotjs.path, "#ffffff"],
};

const extension = (path: string) => path.split(".").pop()!;

/** By file extension. TSX and JSX are both React, in the color of their language. */
const FILES: Record<string, Logo> = {
  ...Object.fromEntries(LANGUAGES.map(({ id, file }) => [extension(file), KINDS[id]])),
  tsx: [siReact.path, "#4b9ce8"],
  jsx: [siReact.path, "#f7df1e"],
  css: [siCss.path, "#b48be8"],
  json: [siJson.path, "#e8c547"],
  svg: [siSvg.path, "#ffb13b"],
};

function Icon({ logo: [path, color], className }: { logo: Logo; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={{ fill: color }} aria-hidden>
      <path d={path} />
    </svg>
  );
}

type Props = { className?: string };

export const KindIcon = ({ kind, className = "size-4" }: Props & { kind: ProjectKind }) => (
  <Icon logo={KINDS[kind]} className={`shrink-0 ${className}`} />
);

export function FileIcon({ path, className = "size-3.5" }: Props & { path: string }) {
  const logo = FILES[extension(path)];
  return logo ? (
    <Icon logo={logo} className={`shrink-0 ${className}`} />
  ) : (
    <File className={`shrink-0 ${className}`} aria-hidden />
  );
}
