import type { Metadata } from "next";
import Link from "next/link";
import { FileIcon, KindIcon } from "@/components/tech-icon";
import { JsonLd } from "@/components/site/json-ld";
import { Button } from "@/components/ui/button";
import { appUrl } from "@/env";
import { PAGE_KINDS, pageOf, pagePath } from "@/lib/pages";
import { starterFiles, type ProjectKind } from "@/lib/project";
import { OPEN_GRAPH, SITE } from "@/lib/site";

// Any other address is a 404.
export const dynamicParams = false;
export const generateStaticParams = () => PAGE_KINDS.map((kind) => ({ kind }));

type Props = PageProps<"/run/[kind]">;
const kindOf = async ({ params }: Pick<Props, "params">) => (await params).kind as ProjectKind;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const kind = await kindOf(props);
  const { heading, summary } = pageOf(kind);
  return {
    title: heading,
    description: summary,
    alternates: { canonical: pagePath(kind) },
    openGraph: { ...OPEN_GRAPH, title: heading, description: summary, url: pagePath(kind) },
  };
}

export default async function RunPage(props: Props) {
  const kind = await kindOf(props);
  const { heading, label, summary, version, facts, example } = pageOf(kind);
  const [file, starter] = Object.entries(starterFiles(kind))[0];
  const href = `/workspace?language=${kind}${example ? "&example=1" : ""}` as const;

  return (
    <article className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6 md:py-14">
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: SITE.name, item: appUrl() },
            {
              "@type": "ListItem",
              position: 2,
              name: heading,
              item: new URL(pagePath(kind), appUrl()).href,
            },
          ],
        }}
      />
      <header className="flex flex-col items-start gap-5">
        <h1 className="flex items-center gap-4 font-mono text-3xl font-bold text-balance sm:text-4xl">
          <KindIcon kind={kind} className="size-10 sm:size-12" /> {heading}
        </h1>
        <p className="max-w-3xl text-lg text-pretty text-muted-foreground">{summary}</p>
        <Button asChild size="lg" className="h-11 px-5 text-base">
          <Link href={href}>{example ? "Run this example" : `Open the ${label} project`}</Link>
        </Button>
      </header>

      <div className="grid items-start gap-10 lg:grid-cols-[3fr_2fr]">
        <figure className="min-w-0 overflow-hidden rounded-lg border bg-card">
          <figcaption className="flex items-center gap-2 border-b px-4 py-2.5 text-sm text-muted-foreground">
            <FileIcon path={file} />
            <code>{file}</code>
          </figcaption>
          <pre
            tabIndex={0}
            className="overflow-x-auto p-4 font-mono text-sm leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <code>{example?.code ?? starter}</code>
          </pre>
          {example && (
            <div className="border-t">
              <p className="px-4 pt-3 text-sm text-muted-foreground">Output</p>
              <pre className="overflow-x-auto px-4 pt-1 pb-4 font-mono text-sm leading-relaxed text-primary">
                <samp>{example.output}</samp>
              </pre>
            </div>
          )}
        </figure>
        <div className="flex flex-col gap-8">
          {example && (
            <section>
              <h2 className="font-mono text-lg font-bold">About this example</h2>
              <p className="mt-3 text-muted-foreground">{example.about}</p>
            </section>
          )}
          <section>
            <h2 className="font-mono text-lg font-bold">{version} on Code-Space</h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-muted-foreground marker:text-primary">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
              <li>
                {example
                  ? "A run can take 10 seconds and print 64 KB"
                  : "A preview runs for up to 10 minutes"}
              </li>
            </ul>
          </section>
          <section>
            <h2 className="font-mono text-lg font-bold">Where it runs</h2>
            <p className="mt-3 text-muted-foreground">
              Every {example ? "run" : "preview"} gets a new microVM without a network, which is
              deleted afterwards.{" "}
              <Link href="/#how" className="text-foreground underline underline-offset-4">
                See how it works
              </Link>
            </p>
          </section>
        </div>
      </div>
    </article>
  );
}
