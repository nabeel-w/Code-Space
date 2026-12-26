import { getLanguage, LANGUAGE_IDS, type LanguageId } from "./languages";
import { getTemplate, TEMPLATE_IDS, type TemplateId } from "./templates";

/** A single-file program, or a frontend project made from a template. */
export type ProjectKind = LanguageId | TemplateId;
/** Code by path. */
export type ProjectFiles = Record<string, string>;

export const isTemplate = (kind: ProjectKind): kind is TemplateId =>
  TEMPLATE_IDS.some((id) => id === kind);

export const isProjectKind = (value: unknown): value is ProjectKind =>
  [...LANGUAGE_IDS, ...TEMPLATE_IDS].some((id) => id === value);

/** The files of a new project. `code` replaces the starter of a single-file program. */
export function starterFiles(kind: ProjectKind, code?: string): ProjectFiles {
  if (isTemplate(kind)) return { ...getTemplate(kind).files };
  const { file, starter } = getLanguage(kind);
  return { [file]: code ?? starter };
}

export const labelOf = (kind: ProjectKind): string =>
  isTemplate(kind) ? getTemplate(kind).label : getLanguage(kind).label;

export type SavedProject = {
  /** Null until it is saved. */
  id: string | null;
  kind: ProjectKind;
  title: string;
  files: ProjectFiles;
};

export const newProject = (kind: ProjectKind, code?: string): SavedProject => ({
  id: null,
  kind,
  title: "Untitled",
  files: starterFiles(kind, code),
});
