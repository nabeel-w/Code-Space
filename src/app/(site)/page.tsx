import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { KeyRound, MonitorPlay, SquareTerminal } from "lucide-react";
import banner from "@/assets/banner.webp";
import dome from "@/assets/dome.webp";
import escape from "@/assets/escape.webp";
import workspace from "@/assets/workspace.webp";
import { DemoTerminal } from "@/components/landing/demo-terminal";
import { Lifecycle } from "@/components/landing/lifecycle";
import { JsonLd } from "@/components/site/json-ld";
import { KindIcon } from "@/components/tech-icon";
import { Button } from "@/components/ui/button";
import { appUrl } from "@/env";
import { FAQ } from "@/lib/faq";
import { PAGE_KINDS, pageOf, pagePath } from "@/lib/pages";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FEATURES = [
  {
    icon: MonitorPlay,
    title: "Previews that follow your typing",
    text: "React, TanStack and Next.js projects run on a real dev server with hot reload. Your components keep their state while you edit.",
  },
  {
    icon: SquareTerminal,
    title: "A real Linux terminal",
    text: "Every compiler is installed, and the file you are editing is always there. If the connection drops, you get your shell back.",
  },
  {
    icon: KeyRound,
    title: "Private by default",
    text: "Saved code and environment variables are encrypted before they are stored. Only you can open them.",
  },
];

const BLOCKED = [
  ["Use the network", "There is no connection, so nothing can be downloaded or leaked."],
  ["Look around", "Other folders, processes and system settings are hidden."],
  ["Become root", "It has no privileges, and no way to get any."],
  ["Run forever", "Time, output, processes and memory are all limited."],
  ["Meet your neighbors", "No two users ever share a machine."],
  ["Leave anything behind", "The microVM is deleted when the run ends."],
];

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section
      id={id}
      className="mx-auto flex w-full max-w-6xl scroll-mt-14 flex-col gap-8 px-4 py-14 sm:px-6 md:py-20"
    >
      <h2 className="max-w-2xl font-mono text-2xl font-bold text-balance sm:text-3xl">{title}</h2>
      {children}
    </section>
  );
}

export default function HomePage() {
  const url = appUrl();
  return (
    <>
      <JsonLd
        data={{
          "@graph": [
            { "@type": "WebSite", name: SITE.name, url },
            {
              "@type": "WebApplication",
              name: SITE.name,
              url,
              description: SITE.description,
              applicationCategory: "DeveloperApplication",
              operatingSystem: "Any",
              offers: { "@type": "Offer", price: 0, priceCurrency: "EUR" },
            },
            {
              "@type": "FAQPage",
              mainEntity: FAQ.map(({ question, answer }) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            },
          ],
        }}
      />

      <section className="mx-auto grid w-full max-w-6xl items-center gap-2 px-4 pt-10 sm:px-6 md:grid-cols-[6fr_5fr] md:pt-6">
        <div className="flex flex-col items-start gap-6">
          <h1 className="font-mono text-4xl leading-[1.1] font-bold text-balance sm:text-5xl lg:text-6xl">
            Every run gets its own{" "}
            <span className="text-primary [text-shadow:0_0_30px_#00ff6680]">tiny computer</span>
          </h1>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            Write code in your browser and run it in a sealed microVM that is deleted afterwards. 11
            languages, live React and Next.js previews, and a real terminal.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-11 px-5 text-base">
              <Link href="/register">Start coding</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
              <a href="#demo">Try to break it</a>
            </Button>
          </div>
        </div>
        <Image
          src={dome}
          alt="A small retro computer with a smiling green face, sealed under a glass dome"
          preload
          sizes="(min-width: 1152px) 520px, (min-width: 768px) 45vw, 100vw"
          className="mx-auto w-full max-w-md [mask-image:linear-gradient(black_85%,transparent)] mix-blend-lighten md:max-w-none"
        />
      </section>

      <Section id="demo" title="Go on, try to break it">
        <p className="-mt-4 max-w-2xl text-muted-foreground">
          This prompt uses the same threat engine that checks every program on Code-Space, running
          in your browser.
        </p>
        <DemoTerminal />
      </Section>

      <Section id="how" title="What happens when you press Run">
        <Lifecycle />
      </Section>

      <Section title="Your editor, your results and a shell, side by side">
        <Image
          src={workspace}
          alt="The Code-Space workspace, with a Next.js project in the editor and its live preview next to it"
          sizes="(min-width: 1152px) 1104px, (min-width: 640px) 100vw, 180vw"
          // Phones get the right half, so that it can still be read.
          className="w-full rounded-lg border object-cover object-right max-sm:aspect-square"
        />
        <ul className="grid gap-8 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <h3 className="flex items-center gap-2 font-medium">
                <Icon className="size-5 shrink-0 text-primary" aria-hidden /> {title}
              </h3>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="languages" title="11 languages and 3 frameworks, ready to run">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-4">
          {PAGE_KINDS.map((kind) => {
            const { label, version } = pageOf(kind);
            return (
              <li key={kind} className="bg-background">
                <Link
                  href={pagePath(kind)}
                  className="flex h-full items-center gap-3 p-4 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:p-5"
                >
                  <KindIcon kind={kind} className="size-6 sm:size-7" />
                  <span className="min-w-0">
                    <span className="block font-medium">{label}</span>
                    <span className="block text-sm text-muted-foreground">{version}</span>
                  </span>
                </Link>
              </li>
            );
          })}
          <li className="flex items-center bg-background p-4 text-sm text-muted-foreground max-sm:col-span-2 sm:p-5 lg:col-span-2">
            Pick one to see an example you can run.
          </li>
        </ul>
      </Section>

      <Section title="What your code cannot do">
        <div className="grid items-center gap-8 md:grid-cols-[5fr_6fr]">
          <Image
            src={escape}
            alt="A cartoon bomb, a beetle and a crowbar fail to break out of the glass dome, while the computer inside looks amused"
            sizes="(min-width: 768px) 45vw, 100vw"
            className="mx-auto w-full max-w-md [mask-image:linear-gradient(black_85%,transparent)] mix-blend-lighten"
          />
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {BLOCKED.map(([what, why]) => (
              <div key={what}>
                <dt className="font-mono font-medium text-destructive line-through decoration-2">
                  {what}
                </dt>
                <dd className="mt-1 text-sm text-muted-foreground">{why}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section id="questions" title="Questions">
        <div className="divide-y rounded-lg border">
          {FAQ.map(({ question, answer }) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer items-center justify-between gap-4 rounded p-4 font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:px-6 [&::-webkit-details-marker]:hidden">
                {question}
                <span className="font-mono text-xl text-primary group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="max-w-3xl px-4 pb-5 text-muted-foreground sm:px-6">{answer}</p>
            </details>
          ))}
        </div>
      </Section>

      <section className="mx-auto flex w-full max-w-6xl flex-col items-center gap-6 px-4 pt-6 pb-20 text-center sm:px-6">
        <Image
          src={banner}
          alt=""
          sizes="(min-width: 1152px) 1104px, 100vw"
          className="w-full [mask-image:linear-gradient(black_80%,transparent)] mix-blend-lighten"
        />
        <h2 className="font-mono text-2xl font-bold text-balance sm:text-3xl">
          There is a tiny computer waiting for you
        </h2>
        <Button asChild size="lg" className="h-11 px-5 text-base">
          <Link href="/register">Create a free account</Link>
        </Button>
      </section>
    </>
  );
}
