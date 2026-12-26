import type { ReactNode } from "react";

/** The date a policy last changed. Update it together with the text. */
export const POLICY_DATE = "27 December 2026";

/** A page of plain text, such as a policy. */
export function Prose({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 leading-relaxed text-muted-foreground sm:px-6 md:py-16 [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:font-mono [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_li]:mt-2 [&_p]:mt-3 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-primary">
      <h1 className="font-mono text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
      {updated && <p>Last changed on {updated}</p>}
      {children}
    </article>
  );
}

/** How to reach whoever runs the site. */
export function Contact() {
  const email = process.env.SUPPORT_EMAIL;
  return email ? (
    <a href={`mailto:${email}`}>{email}</a>
  ) : (
    <a href="https://github.com/nabeel-w">nabeel-w on GitHub</a>
  );
}
