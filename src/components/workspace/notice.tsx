import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Fills an empty pane: what it is for, and what to do next. */
export function Notice({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 overflow-auto p-6 text-center">
      <Icon className="size-8 text-primary" aria-hidden />
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action}
    </div>
  );
}
