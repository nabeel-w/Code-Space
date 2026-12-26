import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { currentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <h1 className="font-mono text-2xl font-bold">Hello, {user.name}</h1>
      <SignOutButton />
    </main>
  );
}
