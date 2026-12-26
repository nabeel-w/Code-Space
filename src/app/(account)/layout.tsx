import type { Metadata } from "next";
import Link from "next/link";
import { AccountNav } from "@/components/account/nav";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site/footer";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { robots: { index: false } };

export default function AccountLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="rounded max-sm:hidden" aria-label="Code-Space home">
            <Logo />
          </Link>
          <AccountNav />
          <Button asChild className="ml-auto">
            <Link href="/workspace">Open workspace</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
