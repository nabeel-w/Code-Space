import { card, CARD_SIZE } from "@/lib/card";
import { PAGE_KINDS, pageOf } from "@/lib/pages";
import type { ProjectKind } from "@/lib/project";

export const alt = "A small computer under a glass dome, on Code-Space";
export const size = CARD_SIZE;
export const contentType = "image/png";

export const generateStaticParams = () => PAGE_KINDS.map((kind) => ({ kind }));

export default async function Image({ params }: { params: Promise<{ kind: string }> }) {
  const { heading, version } = pageOf((await params).kind as ProjectKind);
  return card(heading, version);
}
