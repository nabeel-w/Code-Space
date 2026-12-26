"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

type Result = { error: { message?: string; status: number } | null };

/** Runs a change, and reports how it went. */
function useChange(success: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function change(request: () => Promise<Result>): Promise<boolean> {
    setPending(true);
    const { error } = await request().catch(() => ({
      error: { status: 0, message: "Could not reach the server. Try again." },
    }));
    setPending(false);
    if (error) {
      toast.error(
        error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : (error.message ?? "That did not work. Try again."),
      );
      return false;
    }
    toast.success(success);
    router.refresh();
    return true;
  }
  return { pending, change };
}

export function NameForm({ name }: { name: string }) {
  const { pending, change } = useChange("Name changed.");
  return (
    <form
      className="flex max-w-md flex-col gap-2"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name"));
        change(() => authClient.updateUser({ name }));
      }}
    >
      <Label htmlFor="name">Name</Label>
      <div className="flex gap-2">
        <Input
          id="name"
          name="name"
          defaultValue={name}
          autoComplete="name"
          maxLength={80}
          required
        />
        <Button type="submit" variant="outline" disabled={pending}>
          Save
        </Button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const { pending, change } = useChange("Password changed. Your other devices are signed out.");
  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const done = await change(() =>
          authClient.changePassword({
            currentPassword: String(data.get("current")),
            newPassword: String(data.get("new")),
            revokeOtherSessions: true,
          }),
        );
        if (done) form.reset();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="current">Current password</Label>
        <Input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new">New password</Label>
        <Input
          id="new"
          name="new"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          aria-describedby="new-hint"
          required
        />
        <p id="new-hint" className="text-sm text-muted-foreground">
          At least 10 characters. Your other devices will be signed out.
        </p>
      </div>
      <Button type="submit" variant="outline" className="self-start" disabled={pending}>
        {pending ? "Changing…" : "Change password"}
      </Button>
    </form>
  );
}
