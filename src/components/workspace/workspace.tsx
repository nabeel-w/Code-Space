"use client";

import {
  Code,
  Files,
  LoaderCircle,
  MonitorPlay,
  PanelLeft,
  Play,
  Save,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/logo";
import { KindIcon } from "@/components/tech-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLive, type LiveInfo } from "@/hooks/use-live";
import { api, ApiFailure, messageOf } from "@/lib/api-client";
import { CREDIT_COST } from "@/lib/credits";
import { LANGUAGES } from "@/lib/languages";
import {
  isTemplate,
  labelOf,
  newProject,
  type ProjectFiles,
  type ProjectKind,
  type SavedProject,
} from "@/lib/project";
import { TEMPLATES } from "@/lib/templates";
import { AgentPanel } from "./agent-panel";
import { Editor } from "./editor";
import { FileTabs } from "./file-tabs";
import { InputPanel, splitArgs, type ProgramInput } from "./input-panel";
import { OutputPanel, type RunState } from "./output-panel";
import { PreviewPanel } from "./preview-panel";
import { SnippetsPanel, type SnippetSummary } from "./snippets-panel";
import { Split } from "./split";
import { TerminalPanel, type TerminalInfo } from "./terminal-panel";
import { useProject } from "./use-project";
import { UserMenu } from "./user-menu";
import { VariablesDialog } from "./variables-dialog";

export type WorkspaceProps = {
  user: { id: string; name: string };
  creditsLeft: number;
  /** Null while the agent is not available. */
  agent: { left: number; limit: number } | null;
  snippets: SnippetSummary[];
  requested: SavedProject | null;
};

type Snippet = SnippetSummary & { files: ProjectFiles };
type Panel = "output" | "input" | "preview" | "terminal" | "agent";
type View = "files" | "code" | "results";
type Confirm = { title: string; text: string; action: string; run: () => void };

const VIEWS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "files", label: "Saved", icon: Files },
  { id: "code", label: "Code", icon: Code },
  { id: "results", label: "Results", icon: MonitorPlay },
];

const SYNC_DELAY_MS = 600;

export function Workspace({
  user,
  creditsLeft,
  agent,
  snippets: initial,
  requested,
}: WorkspaceProps) {
  const { project, dirty, dispatch, openProject } = useProject(user.id, requested);
  const [snippets, setSnippets] = useState(initial);
  const [credits, setCredits] = useState(creditsLeft);
  const [agentUses, setAgentUses] = useState(agent?.left ?? 0);
  const [saving, setSaving] = useState(false);
  const [run, setRun] = useState<RunState>({ status: "idle" });
  const [input, setInput] = useState<ProgramInput>({ stdin: "", args: "" });
  const [panel, setPanel] = useState<Panel>("output");
  const [view, setView] = useState<View>("code");
  const [sidebar, setSidebar] = useState(true);
  const [variables, setVariables] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const preview = useLive<LiveInfo>("/api/previews");
  const terminal = useLive<TerminalInfo>("/api/terminals");
  const { kind, files, active } = project;
  const template = isTemplate(kind) ? kind : null;
  // A frontend project has no output or input, so fall back to its preview.
  const shown: Panel = template
    ? panel === "terminal" || panel === "agent"
      ? panel
      : "preview"
    : panel === "preview"
      ? "output"
      : panel;

  const spend = (amount: number) => setCredits((left) => Math.max(0, left - amount));
  const show = (next: Panel) => {
    setPanel(next);
    setView("results");
  };

  // Previews: send edits once typing pauses.
  const sent = useRef<ProjectFiles>({});
  const [syncError, setSyncError] = useState<ApiFailure | null>(null);
  const previewId = preview.state.status === "running" ? preview.state.info.id : null;
  useEffect(() => {
    if (!previewId) return;
    const timer = setTimeout(async () => {
      const changed = Object.fromEntries(
        Object.entries(files).filter(([path, code]) => sent.current[path] !== code),
      );
      if (!Object.keys(changed).length) return;
      sent.current = { ...sent.current, ...changed };
      try {
        await api("PATCH", `/api/sandboxes/${previewId}`, { files: changed });
        setSyncError(null);
      } catch (error) {
        // Forget them, so that the next edit sends them again.
        for (const path of Object.keys(changed)) delete sent.current[path];
        if (error instanceof ApiFailure) setSyncError(error);
      }
    }, SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [previewId, files]);

  async function startPreview() {
    show("preview");
    setSyncError(null);
    sent.current = files;
    if (await preview.start({ template: kind, files })) spend(CREDIT_COST.preview);
  }

  async function startTerminal() {
    show("terminal");
    if (await terminal.start()) spend(CREDIT_COST.terminal);
  }

  async function runCode() {
    if (template) return previewId ? show("preview") : startPreview();
    if (run.status === "running") return;
    show("output");
    setRun({ status: "running" });
    try {
      const result = await api<Extract<RunState, { status: "done" }>["result"]>(
        "POST",
        "/api/run",
        { language: kind, code: files[active], stdin: input.stdin, args: splitArgs(input.args) },
      );
      setRun({ status: "done", result });
      spend(CREDIT_COST.snippet);
    } catch (error) {
      setRun({
        status: "failed",
        error: error instanceof ApiFailure ? error : new ApiFailure(messageOf(error), 0),
      });
    }
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    const title = project.title.trim() || "Untitled";
    try {
      const { snippet } = project.id
        ? await api<{ snippet: Snippet }>("PATCH", `/api/snippets/${project.id}`, { title, files })
        : await api<{ snippet: Snippet }>("POST", "/api/snippets", {
            title,
            language: kind,
            files,
          });
      if (title !== project.title) dispatch({ type: "title", title });
      dispatch({ type: "saved", id: snippet.id, title, files });
      setSnippets((list) => [snippet, ...list.filter(({ id }) => id !== snippet.id)]);
      setAddress(snippet.id);
      toast.success("Saved");
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setSaving(false);
    }
  }

  const setAddress = (id: string | null) =>
    window.history.replaceState(null, "", id ? `/workspace?snippet=${id}` : "/workspace");

  function switchTo(next: SavedProject) {
    preview.stop();
    setRun({ status: "idle" });
    setSyncError(null);
    openProject(next);
    setAddress(next.id);
    setView("code");
  }

  /** Asks first when the open project has changes that would be lost. */
  function whenSafe(action: () => void) {
    if (!dirty) return action();
    setConfirm({
      title: "Discard your changes?",
      text: `"${project.title}" has changes that are not saved.`,
      action: "Discard",
      run: action,
    });
  }

  const openSnippet = (id: string) =>
    whenSafe(async () => {
      try {
        const { snippet } = await api<{ snippet: Snippet }>("GET", `/api/snippets/${id}`);
        switchTo({ id, kind: snippet.language, title: snippet.title, files: snippet.files });
      } catch (error) {
        toast.error(messageOf(error));
      }
    });

  const removeSnippet = (snippet: SnippetSummary) =>
    setConfirm({
      title: `Delete "${snippet.title}"?`,
      text: "This cannot be undone.",
      action: "Delete",
      run: async () => {
        try {
          await api("DELETE", `/api/snippets/${snippet.id}`);
          setSnippets((list) => list.filter(({ id }) => id !== snippet.id));
          if (project.id === snippet.id) switchTo(newProject(kind));
        } catch (error) {
          toast.error(messageOf(error));
        }
      },
    });

  function removeFile(path: string) {
    setConfirm({
      title: `Delete ${path}?`,
      text: "A running preview keeps the file until you restart it.",
      action: "Delete",
      run: () => dispatch({ type: "remove", path }),
    });
  }

  const code = files[active];
  const terminalFile = useMemo(
    () => (template ? null : { name: active, content: code }),
    [template, active, code],
  );
  const lastRun = useMemo(() => {
    if (run.status !== "done") return null;
    const { status, stdout, stderr, exitCode } = run.result;
    return { status, stdout, stderr, exitCode };
  }, [run]);
  const busy = run.status === "running" || preview.state.status === "starting";

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b px-2 py-2 md:px-3">
        <Button
          variant="ghost"
          size="icon"
          className="hidden md:inline-flex"
          aria-label="Saved code"
          aria-expanded={sidebar}
          onClick={() => setSidebar(!sidebar)}
        >
          <PanelLeft aria-hidden />
        </Button>
        <Link href="/" className="hidden rounded lg:block" aria-label="Code-Space home">
          <Logo />
        </Link>
        <Select
          value={kind}
          onValueChange={(next) => whenSafe(() => switchTo(newProject(next as ProjectKind)))}
        >
          <SelectTrigger aria-label="Language or framework" className="shrink-0 md:w-40">
            <SelectValue>
              <KindIcon kind={kind} />
              <span className="max-md:sr-only">{labelOf(kind)}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectGroup>
              <SelectLabel>Frontend projects</SelectLabel>
              {TEMPLATES.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  <KindIcon kind={id} /> {label}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Languages</SelectLabel>
              {LANGUAGES.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  <KindIcon kind={id} /> {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <input
          aria-label="Title"
          value={project.title}
          maxLength={80}
          onChange={(event) => dispatch({ type: "title", title: event.target.value })}
          className="h-8 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-base outline-none hover:border-input focus-visible:border-ring md:max-w-64 md:text-sm"
        />
        {dirty && <span className="hidden text-xs text-muted-foreground md:inline">Not saved</span>}
        <span className="hidden flex-1 md:block" />
        <Link
          href="/profile"
          className="hidden items-center gap-1 rounded px-2 text-sm text-muted-foreground hover:text-foreground sm:flex"
          aria-label={`${credits} credits left today`}
        >
          <Zap className="size-4" aria-hidden /> {credits}
        </Link>
        <Button variant="outline" onClick={save} disabled={saving || (!dirty && !!project.id)}>
          <Save aria-hidden />
          <span className="max-md:sr-only">Save</span>
        </Button>
        <Button onClick={runCode} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Play aria-hidden />}
          {template ? "Preview" : "Run"}
        </Button>
        <UserMenu name={user.name} onVariables={() => setVariables(true)} />
      </header>

      <main className="flex min-h-0 flex-1">
        <h1 className="sr-only">Workspace</h1>
        <aside
          className={`w-full shrink-0 border-r md:w-60 ${view === "files" ? "" : "max-md:hidden"} ${
            sidebar ? "" : "md:hidden"
          }`}
        >
          <SnippetsPanel
            snippets={snippets}
            currentId={project.id}
            onOpen={openSnippet}
            onNew={() => whenSafe(() => switchTo(newProject(kind)))}
            onDelete={removeSnippet}
          />
        </aside>
        <div className={`flex min-w-0 flex-1 ${view === "files" ? "max-md:hidden" : ""}`}>
          <Split
            visible={view === "code" ? "left" : "right"}
            left={
              <section aria-label="Editor" className="flex h-full flex-col">
                {template && (
                  <FileTabs
                    template={template}
                    paths={Object.keys(files)}
                    active={active}
                    onSelect={(path) => dispatch({ type: "select", path })}
                    onAdd={(path) => dispatch({ type: "add", path })}
                    onRemove={removeFile}
                  />
                )}
                <div className="min-h-0 flex-1">
                  <Editor
                    key={project.key}
                    path={active}
                    value={code}
                    revision={project.revision}
                    onChange={(next) => dispatch({ type: "edit", path: active, code: next })}
                    onRun={runCode}
                    onSave={save}
                  />
                </div>
              </section>
            }
            right={
              <Tabs
                value={shown}
                onValueChange={(next) => setPanel(next as Panel)}
                className="h-full gap-0"
              >
                <div className="shrink-0 border-b px-2 py-1">
                  <TabsList variant="line">
                    {template ? (
                      <TabsTrigger value="preview">Preview</TabsTrigger>
                    ) : (
                      <>
                        <TabsTrigger value="output">Output</TabsTrigger>
                        <TabsTrigger value="input">Input</TabsTrigger>
                      </>
                    )}
                    <TabsTrigger value="terminal">Terminal</TabsTrigger>
                    {agent && <TabsTrigger value="agent">Agent</TabsTrigger>}
                  </TabsList>
                </div>
                <TabsContent value="output" className="min-h-0">
                  <OutputPanel run={run} />
                </TabsContent>
                <TabsContent value="input" className="min-h-0">
                  <InputPanel value={input} onChange={setInput} />
                </TabsContent>
                {/* These stay mounted, so that switching tabs does not restart them. */}
                <TabsContent
                  value="preview"
                  forceMount
                  className="min-h-0 data-[state=inactive]:hidden"
                >
                  {template && (
                    <PreviewPanel live={preview} onStart={startPreview} syncError={syncError} />
                  )}
                </TabsContent>
                <TabsContent
                  value="terminal"
                  forceMount
                  className="min-h-0 data-[state=inactive]:hidden"
                >
                  <TerminalPanel live={terminal} onStart={startTerminal} file={terminalFile} />
                </TabsContent>
                {agent && (
                  <TabsContent
                    value="agent"
                    forceMount
                    className="min-h-0 data-[state=inactive]:hidden"
                  >
                    <AgentPanel
                      key={project.key}
                      kind={kind}
                      files={files}
                      lastRun={lastRun}
                      uses={{ left: agentUses, limit: agent.limit }}
                      onUses={(change) => setAgentUses((left) => Math.max(0, left + change))}
                      onTest={() => spend(CREDIT_COST.snippet)}
                      onAccept={(changed) => dispatch({ type: "replace", files: changed })}
                    />
                  </TabsContent>
                )}
              </Tabs>
            }
          />
        </div>
      </main>

      <nav aria-label="Views" className="grid shrink-0 grid-cols-3 border-t md:hidden">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id || undefined}
            onClick={() => setView(id)}
            className={`flex flex-col items-center gap-0.5 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
              view === id ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon className="size-5" aria-hidden /> {label}
          </button>
        ))}
      </nav>

      <VariablesDialog open={variables} onOpenChange={setVariables} />
      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirm?.run}>
              {confirm?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
