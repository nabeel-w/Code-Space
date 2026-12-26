import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type ProgramInput = { stdin: string; args: string };

/** Splits like a shell does for simple cases: spaces separate, and quotes group. */
export function splitArgs(text: string): string[] {
  const parts = text.match(/(?:[^\s"']+|"[^"]*"?|'[^']*'?)+/g) ?? [];
  return parts.map((part) => part.replace(/"([^"]*)"?|'([^']*)'?/g, (_, a, b) => a ?? b));
}

export function InputPanel({
  value,
  onChange,
}: {
  value: ProgramInput;
  onChange: (value: ProgramInput) => void;
}) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-auto p-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="args">Arguments</Label>
        <Input
          id="args"
          value={value.args}
          onChange={(event) => onChange({ ...value, args: event.target.value })}
          placeholder={'--name "Ada Lovelace"'}
          className="font-mono"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </div>
      <div className="flex min-h-40 flex-1 flex-col gap-2">
        <Label htmlFor="stdin">Standard input</Label>
        <Textarea
          id="stdin"
          value={value.stdin}
          onChange={(event) => onChange({ ...value, stdin: event.target.value })}
          placeholder="Text your program reads when it runs"
          className="flex-1 resize-none font-mono"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
