import { FilePlus2, Trash2 } from "lucide-react";
import { KindIcon } from "@/components/tech-icon";
import { Button } from "@/components/ui/button";
import { labelOf, type ProjectKind } from "@/lib/project";

export type SnippetSummary = {
  id: string;
  title: string;
  language: ProjectKind;
  updatedAt: string;
};

export function SnippetsPanel({
  snippets,
  currentId,
  onOpen,
  onNew,
  onDelete,
}: {
  snippets: SnippetSummary[];
  currentId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (snippet: SnippetSummary) => void;
}) {
  return (
    <nav aria-label="Saved code" className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between border-b py-1.5 pr-2 pl-4">
        <h2 className="text-sm font-medium">Saved code</h2>
        <Button variant="ghost" size="sm" onClick={onNew}>
          <FilePlus2 aria-hidden /> New
        </Button>
      </div>
      {snippets.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Code you save appears here.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-auto py-1">
          {snippets.map((snippet) => (
            <li
              key={snippet.id}
              className={`flex items-center gap-1 border-l-2 pr-2 hover:bg-muted ${
                snippet.id === currentId ? "border-primary bg-muted" : "border-transparent"
              }`}
            >
              <button
                type="button"
                onClick={() => onOpen(snippet.id)}
                aria-current={snippet.id === currentId || undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <KindIcon kind={snippet.language} />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{snippet.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {labelOf(snippet.language)}
                  </span>
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${snippet.title}`}
                onClick={() => onDelete(snippet)}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
