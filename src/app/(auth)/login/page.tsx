import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { env } from "@/env";
import { googleError } from "@/lib/google-error";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in", alternates: { canonical: "/login" } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  return (
    <AuthForm
      mode="login"
      next={safeNext(next)}
      google={Boolean(env().GOOGLE_CLIENT_ID)}
      problem={googleError(error)}
    />
  );
}
