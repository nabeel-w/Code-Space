import type { Metadata } from "next";
import Link from "next/link";
import { Contact, POLICY_DATE, Prose } from "@/components/site/prose";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The rules for using Code-Space: what you can run, what is not allowed, and limits.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <Prose title="Terms of service" updated={POLICY_DATE}>
      <p>By using Code-Space, you agree to these terms. They are short, so please read them.</p>

      <h2>Your account</h2>
      <p>
        You must be at least 16 years old. Keep your password to yourself, and use one account. More
        accounts to get around the limits are not allowed.
      </p>

      <h2>Your code</h2>
      <p>
        Your code stays yours. You only allow Code-Space to store it and run it for you. You are
        responsible for having the right to use what you put in it.
      </p>

      <h2>The coding agent</h2>
      <p>
        Its answers come from an AI model and can be wrong. Check them before you use them. What you
        send it goes to OpenAI, as the <Link href="/privacy">privacy policy</Link> describes.
      </p>

      <h2>What is not allowed</h2>
      <ul>
        <li>Mining cryptocurrency, or using the sandboxes as free computing for something else</li>
        <li>Attacking other people or systems, or building and spreading malware</li>
        <li>
          Trying to break out of a sandbox or reach other users&apos; data. If you find a way by
          accident, please <Link href="/support">report it</Link>
        </li>
        <li>Getting around the limits or the security check</li>
        <li>Showing other people a live preview that deceives them, such as a fake sign-in page</li>
        <li>Anything illegal</li>
      </ul>
      <p>Code that looks harmful is blocked automatically. That check can be wrong.</p>

      <h2>Limits</h2>
      <p>
        Code-Space is free. Each user gets a daily allowance, and all users share a monthly one.
        When it runs out, sandboxes stop until there is room again. The limits can change.
      </p>

      <h2>No guarantees</h2>
      <p>
        This is a hobby project, provided as it is. It can be unavailable, lose data or shut down.
        Keep a copy of code that matters to you, and do not put real secrets in a sandbox. As far as
        the law allows, whoever runs Code-Space is not liable for damage that comes from using it.
        This does not limit rights that the law gives you and that cannot be excluded.
      </p>

      <h2>Ending</h2>
      <p>
        You can <Link href="/settings">delete your account</Link> at any time. Accounts that break
        these terms can be limited or deleted.
      </p>

      <h2>Contact and changes</h2>
      <p>
        Questions go to <Contact />. If these terms change, the new version is published here with a
        new date. Also read the <Link href="/privacy">privacy policy</Link>.
      </p>
    </Prose>
  );
}
