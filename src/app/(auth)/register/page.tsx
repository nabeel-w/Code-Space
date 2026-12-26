import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { env } from "@/env";
import { googleError } from "@/lib/google-error";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = {
  title: "Create an account",
  alternates: { canonical: "/register" },
};

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next, error } = await searchParams;
  return (
    <AuthForm
      mode="register"
      next={safeNext(next)}
      google={Boolean(env().GOOGLE_CLIENT_ID)}
      problem={googleError(error)}
    />
  );
}
