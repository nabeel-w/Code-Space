import { structuredPatch } from "diff";
import { FileIcon } from "@/components/tech-icon";

const LOOK = {
  "+": { row: "bg-primary/10 text-primary", label: "Added: " },
  "-": { row: "bg-destructive/10 text-destructive", label: "Removed: " },
  " ": { row: "text-muted-foreground", label: "" },
};

/** Compares a file in the editor with what the agent wants it to be. */
export function Changes({ path, from, to }: { path: string; from: string; to: string }) {
  const { hunks } = structuredPatch(path, path, from, to, "", "", { context: 2 });
  return (
    <section aria-label={`Changes to ${path}`} className="overflow-hidden rounded border">
      <h3 className="flex items-center gap-2 border-b bg-muted/40 px-3 py-1.5 font-mono text-xs">
        <FileIcon path={path} /> {path}
      </h3>
      <div
        tabIndex={0}
        role="region"
        aria-label={`Comparison of ${path}`}
        className="max-h-80 overflow-auto font-mono text-xs leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {hunks.length === 0 && (
          <p className="p-3 text-muted-foreground">The editor already has this.</p>
        )}
        <div className="w-max min-w-full">
          {hunks.map((hunk, index) => (
            <div key={index} className={index ? "border-t border-dashed" : ""}>
              {hunk.lines
                .filter((line) => !line.startsWith("\\"))
                .map((line, row) => {
                  const look = LOOK[line[0] as keyof typeof LOOK];
                  return (
                    <div key={row} className={`flex px-3 whitespace-pre ${look.row}`}>
                      <span className="w-4 shrink-0 select-none" aria-hidden>
                        {line[0]}
                      </span>
                      <span className="sr-only">{look.label}</span>
                      {line.slice(1) || " "}
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
