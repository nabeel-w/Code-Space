"use client";

import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef } from "react";

/** Loads only the grammar that the open file needs. */
async function grammarFor(path: string): Promise<Extension> {
  switch (path.split(".").pop()) {
    case "js":
    case "jsx":
      return (await import("@codemirror/lang-javascript")).javascript({ jsx: true });
    case "ts":
    case "tsx":
      return (await import("@codemirror/lang-javascript")).javascript({
        jsx: path.endsWith("x"),
        typescript: true,
      });
    case "py":
      return (await import("@codemirror/lang-python")).python();
    case "c":
    case "cpp":
      return (await import("@codemirror/lang-cpp")).cpp();
    case "php":
      return (await import("@codemirror/lang-php")).php();
    case "go":
      return (await import("@codemirror/lang-go")).go();
    case "rs":
      return (await import("@codemirror/lang-rust")).rust();
    case "java":
      return (await import("@codemirror/lang-java")).java();
    case "css":
      return (await import("@codemirror/lang-css")).css();
    case "json":
      return (await import("@codemirror/lang-json")).json();
    case "rb":
      return StreamLanguage.define((await import("@codemirror/legacy-modes/mode/ruby")).ruby);
    case "sh":
      return StreamLanguage.define((await import("@codemirror/legacy-modes/mode/shell")).shell);
    default:
      return [];
  }
}

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "var(--foreground)" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "var(--font-jetbrains)", lineHeight: "1.65" },
    ".cm-content": { padding: "0.75rem 0", caretColor: "var(--primary)" },
    ".cm-cursor": { borderLeftColor: "var(--primary)", borderLeftWidth: "2px" },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "#4d7359",
      border: "none",
      paddingLeft: "0.25rem",
    },
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#00ff660a" },
    ".cm-activeLineGutter": { color: "var(--foreground)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
      backgroundColor: "#00ff6633 !important",
    },
    ".cm-matchingBracket": { backgroundColor: "#00ff6633", outline: "1px solid #00ff6666" },
    ".cm-selectionMatch": { backgroundColor: "#00ff661f" },
    ".cm-panels": { backgroundColor: "var(--card)", color: "var(--foreground)" },
    ".cm-panels input": { backgroundColor: "var(--background)", color: "var(--foreground)" },
  },
  { dark: true },
);

const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: "#00ff66" },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: "#ffcc4d" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "#f79ac0" },
  { tag: [tags.comment, tags.meta], color: "#6f9a7b", fontStyle: "italic" },
  { tag: [tags.typeName, tags.className, tags.tagName, tags.namespace], color: "#5cc8fa" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#a5f3c0" },
  { tag: [tags.attributeName, tags.propertyName], color: "#9fd8b0" },
  { tag: tags.invalid, color: "#ff6b6b" },
]);

type Props = {
  path: string;
  value: string;
  /** Change it to make the editor take over `value`, which it otherwise only reads at first. */
  revision: number;
  onChange: (value: string) => void;
  onRun: () => void;
  onSave: () => void;
};

/**
 * Edits one file at a time and remembers the undo history of the others.
 * Give it a new `key` when another project is opened.
 */
export function Editor({ path, value, revision, onChange, onRun, onSave }: Props) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const states = useRef(new Map<string, EditorState>());
  const handlers = useRef({ onChange, onRun, onSave });
  const initial = useRef(value);

  useEffect(() => {
    handlers.current = { onChange, onRun, onSave };
    initial.current = value;
  });

  useEffect(() => {
    const editor = new EditorView({ parent: parent.current! });
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useEffect(() => {
    const editor = view.current!;
    const saved = states.current;
    const grammar = new Compartment();
    const run = (name: "onRun" | "onSave") => () => {
      handlers.current[name]();
      return true;
    };
    const known = saved.get(path);
    editor.setState(
      known ??
        EditorState.create({
          doc: initial.current,
          extensions: [
            keymap.of([
              { key: "Mod-Enter", run: run("onRun") },
              { key: "Mod-s", run: run("onSave"), preventDefault: true },
              ...closeBracketsKeymap,
              ...searchKeymap,
              ...historyKeymap,
              ...defaultKeymap,
              indentWithTab,
            ]),
            lineNumbers(),
            history(),
            drawSelection(),
            indentOnInput(),
            bracketMatching(),
            closeBrackets(),
            highlightActiveLine(),
            highlightActiveLineGutter(),
            highlightSelectionMatches(),
            indentUnit.of(/\.(py|rs|java|php)$/.test(path) ? "    " : "  "),
            EditorState.tabSize.of(4),
            syntaxHighlighting(colors),
            theme,
            grammar.of([]),
            EditorView.contentAttributes.of({
              "aria-label": `Code, ${path}. Press Escape and then Tab to leave the editor.`,
              autocapitalize: "off",
              autocorrect: "off",
              spellcheck: "false",
            }),
            EditorView.updateListener.of((update) => {
              if (update.docChanged) handlers.current.onChange(update.state.doc.toString());
            }),
          ],
        }),
    );

    let cancelled = false;
    if (!known) {
      grammarFor(path).then(
        (extension) => {
          if (!cancelled) editor.dispatch({ effects: grammar.reconfigure(extension) });
        },
        () => {}, // Plain text still works.
      );
    }
    return () => {
      cancelled = true;
      saved.set(path, editor.state);
    };
  }, [path]);

  const shownRevision = useRef(revision);
  useEffect(() => {
    if (shownRevision.current === revision) return;
    shownRevision.current = revision;
    // The other files are read again when they are opened.
    states.current.clear();
    const editor = view.current!;
    const { doc } = editor.state;
    if (doc.toString() === initial.current) return;
    // A normal edit, so it can be undone.
    editor.dispatch({ changes: { from: 0, to: doc.length, insert: initial.current } });
  }, [revision]);

  // 16px on phones, because iOS zooms the page when smaller text gets focus.
  return <div ref={parent} className="h-full overflow-hidden text-base md:text-sm" />;
}
