import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkspaceLoader } from "@/components/workspace/loader";
import { env } from "@/env";
import { pageOf } from "@/lib/pages";
import { isProjectKind, newProject } from "@/lib/project";
import { isConnected } from "@/server/agent/connection";
import { currentUser } from "@/server/auth";
import { agentUses, creditsUsed, startOfDay } from "@/server/quota";
import { getSnippet, listSnippets } from "@/server/snippets";
import { store } from "@/server/store";

export const metadata: Metadata = { title: "Workspace", robots: { index: false } };

/** `?snippet=` opens saved code. `?language=` starts something new, with `&example=1` from the
 * example on its public page. */
export default async function WorkspacePage({ searchParams }: PageProps<"/workspace">) {
  const { snippet: id, language, example } = await searchParams;
  const user = await currentUser();
  if (!user) {
    const query = new URLSearchParams(isProjectKind(language) ? { language } : {});
    if (example) query.set("example", "1");
    const wanted = `/workspace?${query}`;
    redirect(`/login?next=${encodeURIComponent(wanted)}`);
  }

  const now = new Date();
  const { SANDBOX_AGENT_SNAPSHOT_ID, AGENT_DAILY_USES, DAILY_CREDITS } = env();
  const [snippets, used, connected, uses, snippet] = await Promise.all([
    listSnippets(store(), user.id),
    creditsUsed(store().db, user.id, now),
    isConnected(store().db),
    agentUses(store().db, startOfDay(now), user.id),
    typeof id === "string" ? getSnippet(store(), user.id, id) : null,
  ]);
  const requested = snippet
    ? { id: snippet.id, kind: snippet.language, title: snippet.title, files: snippet.files }
    : isProjectKind(language)
      ? newProject(language, example ? pageOf(language).example?.code : undefined)
      : null;

  return (
    <WorkspaceLoader
      user={{ id: user.id, name: user.name }}
      creditsLeft={Math.max(0, DAILY_CREDITS - used)}
      agent={
        connected && SANDBOX_AGENT_SNAPSHOT_ID && AGENT_DAILY_USES > 0
          ? { left: Math.max(0, AGENT_DAILY_USES - uses), limit: AGENT_DAILY_USES }
          : null
      }
      snippets={snippets.map((entry) => ({ ...entry, updatedAt: entry.updatedAt.toISOString() }))}
      requested={requested}
    />
  );
}
