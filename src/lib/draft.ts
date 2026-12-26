import { isProjectKind, type ProjectFiles, type ProjectKind } from "./project";

const KEY = "code-space:draft";

export type Draft = {
  userId: string;
  /** The saved snippet it belongs to, or null for new code. */
  id: string | null;
  kind: ProjectKind;
  title: string;
  files: ProjectFiles;
};

/** Unsaved work, kept on this device so that a reload or a closed tab does not lose it. */
export function readDraft(userId: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const valid = draft?.userId === userId && isProjectKind(draft.kind) && draft.files;
    return valid ? draft : null;
  } catch {
    return null;
  }
}

export function writeDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be full or turned off. Saving to the account still works.
  }
}
