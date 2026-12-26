"use client";

import { LoaderCircle } from "lucide-react";
import dynamic from "next/dynamic";

/** The workspace starts from a draft on this device, so it only renders in the browser. */
export const WorkspaceLoader = dynamic(
  () => import("./workspace").then(({ Workspace }) => Workspace),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-dvh items-center justify-center" role="status">
        <LoaderCircle className="size-6 animate-spin text-primary" aria-label="Loading" />
      </div>
    ),
  },
);
