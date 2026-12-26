import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Prose } from "@/components/site/prose";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Support",
  description: "Get help with Code-Space, report a problem, or report a security issue.",
  alternates: { canonical: "/support" },
};

export default function SupportPage() {
  return (
    <Prose title="Support">
      <h2>Something is broken, or missing</h2>
      <p>
        <a href={`${SITE.repository}/issues/new/choose`}>Open an issue on GitHub</a>. Say what you
        did, what you expected, and what happened. Issues are public, so leave out anything private.
      </p>

      <h2>Questions about your account or data</h2>
      <p>
        Write to <Contact />. You can change your name and password, sign out other devices, and
        delete your account yourself, in your <Link href="/settings">settings</Link>.
      </p>

      <h2>Common problems</h2>
      <ul>
        <li>
          <strong>I forgot my password.</strong> There is no automatic reset yet. Write to the
          address above.
        </li>
        <li>
          <strong>I cannot sign in with Google.</strong> If you registered with a password before,
          sign in with it and connect Google in your settings.
        </li>
        <li>
          <strong>I have no credits left.</strong> They reset at midnight UTC.
        </li>
        <li>
          <strong>My code was blocked, but it is harmless.</strong> The check looks for patterns,
          and can be wrong. The message names what it found. Open an issue with an example, so the
          rule can be fixed.
        </li>
        <li>
          <strong>npm, pip or curl do not work.</strong> Sandboxes have no network, so nothing can
          be downloaded. See the other <Link href="/#questions">questions</Link>.
        </li>
      </ul>

      <h2>Security problems</h2>
      <p>
        Please do not open a public issue. Write to <Contact /> instead, and give me time to fix it
        before you publish anything.
      </p>
    </Prose>
  );
}
