"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { writeDraft } from "@/lib/draft";

/** Deletes the account after asking for the password, for people who have one. */
export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setPending(true);
    setError(undefined);
    const result = await authClient
      .deleteUser(password ? { password: String(password) } : {})
      .catch(() => ({ error: { code: "", message: "Could not reach the server. Try again." } }));
    if (result.error) {
      setPending(false);
      return setError(
        result.error.code === "SESSION_EXPIRED"
          ? "To be sure it is you, sign out, sign in again, and delete the account within 10 minutes."
          : (result.error.message ?? "That did not work. Try again."),
      );
    }
    writeDraft(null);
    router.replace("/");
    router.refresh();
  }

  return (
    <AlertDialog onOpenChange={() => setError(undefined)}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Delete account</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={submit} className="contents">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              Your saved code, environment variables and activity are deleted right away, and
              anything you have running is stopped. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {hasPassword && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="delete-password">Your password</Label>
              <Input
                id="delete-password"
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Keep account</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Deleting…" : "Delete account"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
