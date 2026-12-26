"use client";

import { Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FileIcon } from "@/components/tech-icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getTemplate, isEditablePath, type TemplateId } from "@/lib/templates";

const MAX_FILES = 20;

/** The files of a frontend project. */
export function FileTabs({
  template,
  paths,
  active,
  onSelect,
  onAdd,
  onRemove,
}: {
  template: TemplateId;
  paths: string[];
  active: string;
  onSelect: (path: string) => void;
  onAdd: (path: string) => void;
  onRemove: (path: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = getTemplate(template).project === "web" ? "src/" : "app/";
  const entry = Object.keys(getTemplate(template).files)[0];

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const path = root + String(new FormData(event.currentTarget).get("path")).trim();
    if (paths.includes(path)) return setError("That file already exists.");
    if (!isEditablePath(template, path)) {
      return setError(
        "Use a name such as Button.tsx, ending in tsx, ts, jsx, js, css, json or svg.",
      );
    }
    onAdd(path);
    setAdding(false);
  }

  return (
    <div className="flex shrink-0 items-center overflow-x-auto border-b">
      {paths.map((path) => (
        <div
          key={path}
          className={`flex shrink-0 items-center border-r ${
            path === active ? "bg-muted text-foreground" : "text-muted-foreground"
          }`}
        >
          <button
            type="button"
            aria-current={path === active || undefined}
            onClick={() => onSelect(path)}
            className="flex items-center gap-1.5 px-3 py-2 font-mono text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <FileIcon path={path} /> {path.slice(root.length)}
          </button>
          {path === active && path !== entry && (
            <button
              type="button"
              aria-label={`Delete ${path}`}
              onClick={() => onRemove(path)}
              className="mr-1 rounded p-1 outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3" aria-hidden />
            </button>
          )}
        </div>
      ))}
      <Dialog
        open={adding}
        onOpenChange={(open) => {
          setAdding(open);
          setError(null);
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="mx-1"
            aria-label="Add a file"
            disabled={paths.length >= MAX_FILES}
          >
            <Plus aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a file</DialogTitle>
            <DialogDescription>It is created in {root}. Folders are allowed.</DialogDescription>
          </DialogHeader>
          <form onSubmit={add} className="flex flex-col gap-3">
            <Label htmlFor="new-file">Name</Label>
            <Input
              id="new-file"
              name="path"
              className="font-mono"
              placeholder="components/Button.tsx"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              required
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit">Add file</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
