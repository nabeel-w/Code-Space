import { ShieldAlert } from "lucide-react";
import type { Finding } from "@/server/threats/analyze";

function where({ source, line, file }: Finding): string {
  if (source === "hidden") return "in encoded text";
  if (source === "input") return "in the input or arguments";
  return [file, line && `line ${line}`, source === "comment" && "in a comment"]
    .filter(Boolean)
    .join(", ");
}

/** What the threat engine noticed. */
export function Findings({ title, findings }: { title: string; findings: Finding[] }) {
  return (
    <div className="flex gap-3 border-b bg-warning/5 p-3 text-sm" role="alert">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="font-medium text-warning">{title}</p>
        <ul className="mt-1 text-foreground">
          {findings.map((finding) => (
            <li key={finding.rule}>
              {finding.title} <span className="text-muted-foreground">({where(finding)})</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
