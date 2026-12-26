import { appUrl } from "@/env";
import { FAQ } from "@/lib/faq";
import { PAGE_KINDS, pageOf, pagePath } from "@/lib/pages";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** A plain summary for AI assistants. See https://llmstxt.org. */
export function GET() {
  const pages = PAGE_KINDS.map((kind) => {
    const { heading, summary, version } = pageOf(kind);
    return `- [${heading}](${new URL(pagePath(kind), appUrl())}): ${version}. ${summary}`;
  });
  const questions = FAQ.map(({ question, answer }) => `### ${question}\n\n${answer}`);
  const text = [
    `# ${SITE.name}`,
    `> ${SITE.description}`,
    "## Languages and frameworks",
    pages.join("\n"),
    "## Questions",
    ...questions,
    "## More",
    [
      `- [Source code](${SITE.repository})`,
      ...["support", "privacy", "terms"].map((name) => `- [${name}](${new URL(name, appUrl())})`),
    ].join("\n"),
  ].join("\n\n");
  return new Response(`${text}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
