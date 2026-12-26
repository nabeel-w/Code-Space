import Link from "next/link";
import { Logo } from "@/components/logo";
import { KindIcon } from "@/components/tech-icon";
import { PAGE_KINDS, pagePath } from "@/lib/pages";
import { labelOf } from "@/lib/project";
import { SITE } from "@/lib/site";

const POLICIES = [
  { href: "/support", label: "Support" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1fr_2fr]">
        <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
          <Logo className="text-base text-foreground" />
          <p>One tiny computer for every run.</p>
          <a href={SITE.repository} className="underline underline-offset-4 hover:text-foreground">
            Source code on GitHub
          </a>
          <ul className="flex gap-5">
            {POLICIES.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className="hover:text-foreground">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <nav aria-label="Languages and frameworks">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            {PAGE_KINDS.map((kind) => (
              <li key={kind}>
                <Link
                  href={pagePath(kind)}
                  className="flex items-center gap-2 text-muted-foreground hover:text-foreground"
                >
                  <KindIcon kind={kind} className="size-3.5" /> {labelOf(kind)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
