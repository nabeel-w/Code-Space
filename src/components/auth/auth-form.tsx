"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleButton } from "./google-button";
import { authClient } from "@/lib/auth-client";

const COPY = {
  login: {
    title: "Sign in",
    submit: "Sign in",
    pending: "Signing in…",
    switchText: "New here?",
    switchLabel: "Create an account",
    switchHref: "/register",
  },
  register: {
    title: "Create an account",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: "/login",
  },
} as const;

export function AuthForm({
  mode,
  next,
  google,
  problem,
}: {
  mode: keyof typeof COPY;
  next: string;
  /** Whether Google sign-in is set up. */
  google: boolean;
  /** Why the last sign-in with Google failed. */
  problem?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState(problem);
  const [pending, setPending] = useState(false);
  const copy = COPY[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    setPending(true);
    setError(undefined);

    try {
      const result =
        mode === "login"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ name: String(data.get("name")), email, password });
      if (result.error) {
        setError(
          result.error.status === 429
            ? "Too many attempts. Wait a while and try again."
            : (result.error.message ?? "That did not work. Try again."),
        );
        setPending(false);
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5">
      <h1 className="font-mono text-2xl font-bold">{copy.title}</h1>
      {google && (
        <>
          <GoogleButton next={next} />
          <div className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
            or
          </div>
        </>
      )}
      {mode === "register" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" autoComplete="name" maxLength={80} required />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "register" ? 10 : undefined}
          maxLength={128}
          aria-describedby={mode === "register" ? "password-hint" : undefined}
          required
        />
        {mode === "register" && (
          <p id="password-hint" className="text-sm text-muted-foreground">
            At least 10 characters.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? copy.pending : copy.submit}
      </Button>
      <p className="text-sm text-muted-foreground">
        {copy.switchText}{" "}
        <Link
          href={`${copy.switchHref}?next=${encodeURIComponent(next)}`}
          className="text-primary underline underline-offset-4"
        >
          {copy.switchLabel}
        </Link>
      </p>
      <p className="border-t pt-5 text-sm text-muted-foreground">
        By continuing, you agree to the{" "}
        <Link href="/terms" className="underline underline-offset-4">
          terms
        </Link>{" "}
        and the{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          privacy policy
        </Link>
        . Need help? See{" "}
        <Link href="/support" className="underline underline-offset-4">
          support
        </Link>
        .
      </p>
    </form>
  );
}
