"use client";

import { KeyRound, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, messageOf } from "@/lib/api-client";

type Variable = { name: string; updatedAt: string };

export function VariablesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Environment variables</DialogTitle>
          <DialogDescription>
            Available to your runs, previews and terminals from the next start. Values are encrypted
            and cannot be shown again.
          </DialogDescription>
        </DialogHeader>
        <Variables />
      </DialogContent>
    </Dialog>
  );
}

const load = () =>
  api<{ variables: Variable[] }>("GET", "/api/variables").then(({ variables }) => variables);

function Variables() {
  const [variables, setVariables] = useState<Variable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    load().then(setVariables, (reason) => setError(messageOf(reason)));
  }, []);

  async function change(action: () => Promise<void>): Promise<boolean> {
    setPending(true);
    setError(null);
    try {
      await action();
      setVariables(await load());
      return true;
    } catch (reason) {
      setError(messageOf(reason));
      return false;
    } finally {
      setPending(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name")).trim();
    const path = `/api/variables/${encodeURIComponent(name)}`;
    if (await change(() => api("PUT", path, { value: String(data.get("value")) }))) form.reset();
  }

  return (
    <>
      {variables?.length === 0 && (
        <p className="text-sm text-muted-foreground">You have no variables yet.</p>
      )}
      {variables && variables.length > 0 && (
        <ul className="divide-y rounded border">
          {variables.map(({ name }) => (
            <li key={name} className="flex items-center gap-2 px-3 py-1.5">
              <KeyRound className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <code className="min-w-0 flex-1 truncate text-sm">{name}</code>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${name}`}
                disabled={pending}
                onClick={() => change(() => api("DELETE", `/api/variables/${name}`))}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="variable-name">Name</Label>
          <Input
            id="variable-name"
            name="name"
            className="font-mono"
            placeholder="API_KEY"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="variable-value">Value</Label>
          <Input
            id="variable-value"
            name="value"
            type="password"
            autoComplete="off"
            className="font-mono"
          />
        </div>
        <Button type="submit" disabled={pending}>
          <Plus aria-hidden /> Save
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
