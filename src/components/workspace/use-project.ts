"use client";

import { useCallback, useEffect, useReducer } from "react";
import { readDraft, writeDraft } from "@/lib/draft";
import { newProject, type ProjectFiles, type SavedProject } from "@/lib/project";

export type Project = SavedProject & {
  /** Changes when another project is opened. */
  key: number;
  /** Changes when files were replaced from outside the editor. */
  revision: number;
  active: string;
  /** What the project looked like when it was opened or last saved. */
  saved: string;
};

type Action =
  | { type: "open"; project: SavedProject }
  | { type: "saved"; id: string; title: string; files: ProjectFiles }
  | { type: "title"; title: string }
  | { type: "edit"; path: string; code: string }
  | { type: "replace"; files: ProjectFiles }
  | { type: "select"; path: string }
  | { type: "add"; path: string }
  | { type: "remove"; path: string };

const fingerprint = (title: string, files: ProjectFiles) => JSON.stringify([title, files]);

const open = (project: SavedProject, key: number): Project => ({
  ...project,
  key,
  revision: 0,
  active: Object.keys(project.files)[0],
  saved: fingerprint(project.title, project.files),
});

function reduce(project: Project, action: Action): Project {
  const { files } = project;
  switch (action.type) {
    case "open":
      return open(action.project, project.key + 1);
    case "saved":
      // Compared with what was sent, so typing during the request still counts as unsaved.
      return { ...project, id: action.id, saved: fingerprint(action.title, action.files) };
    case "title":
      return { ...project, title: action.title };
    case "edit":
      return { ...project, files: { ...files, [action.path]: action.code } };
    case "replace":
      return {
        ...project,
        files: { ...files, ...action.files },
        revision: project.revision + 1,
      };
    case "select":
      return { ...project, active: action.path };
    case "add":
      return { ...project, files: { ...files, [action.path]: "" }, active: action.path };
    case "remove": {
      const rest = Object.fromEntries(
        Object.entries(files).filter(([path]) => path !== action.path),
      );
      return { ...project, files: rest, active: Object.keys(rest)[0] };
    }
  }
}

/** The open project. `requested` is what the address asked for, if anything. */
export function useProject(userId: string, requested: SavedProject | null) {
  const [project, dispatch] = useReducer(reduce, null, () => {
    const draft = readDraft(userId);
    const wanted = draft && (!requested || (requested.id !== null && requested.id === draft.id));
    if (!wanted) return open(requested ?? newProject("javascript"), 0);
    const { id, kind, title, files } = draft;
    const restored = open({ id, kind, title, files }, 0);
    const original = requested ?? newProject(kind);
    // Unknown when the draft is for a snippet that is not loaded, so count it as changed.
    return { ...restored, saved: id && !requested ? "" : open(original, 0).saved };
  });

  const dirty = fingerprint(project.title, project.files) !== project.saved;
  const { id, kind, title, files } = project;
  useEffect(() => {
    const timer = setTimeout(
      () => writeDraft(dirty ? { userId, id, kind, title, files } : null),
      300,
    );
    return () => clearTimeout(timer);
  }, [dirty, userId, id, kind, title, files]);

  const openProject = useCallback((next: SavedProject) => {
    dispatch({ type: "open", project: next });
  }, []);

  return { project, dirty, dispatch, openProject };
}
