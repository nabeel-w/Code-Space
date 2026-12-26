import type { LanguageId } from "@/lib/languages";
import { decodeHidden, stripComments } from "./normalize";
import { RULES, type Category, type Rule } from "./rules";

export const FLAG_AT = 30;
export const BLOCK_AT = 100;

export type Verdict = "allow" | "flag" | "block";

export type Finding = {
  rule: string;
  category: Category;
  title: string;
  /** Where the match was. Only a match in code can block a run. */
  source: "code" | "hidden" | "comment" | "input";
  line?: number;
  /** Set when the submission has more than one file. */
  file?: string;
};

export type Analysis = { verdict: Verdict; score: number; findings: Finding[] };

type Submission = { language: LanguageId; code: string; stdin: string; args: string[] };

const matches = (rule: Rule, text: string) => rule.patterns.every((pattern) => pattern.test(text));

function lineOf(rule: Rule, text: string): number {
  const index = rule.patterns.at(-1)!.exec(text)?.index ?? 0;
  return text.slice(0, index).split("\n").length;
}

function inspect({ language, code, stdin, args }: Submission): Finding[] {
  const active = stripComments(code, language);
  const hidden = decodeHidden(active);
  const input = [stdin, ...args].join("\n");

  const findings: Finding[] = [];
  for (const rule of RULES) {
    const found = (source: Finding["source"], line?: number) =>
      findings.push({
        rule: rule.id,
        category: rule.category,
        title: rule.title,
        source,
        ...(line && { line }),
      });

    if (matches(rule, active)) found("code", lineOf(rule, active));
    else if (hidden && matches(rule, `${active}\n${hidden}`)) found("hidden");
    else if (matches(rule, code)) found("comment", lineOf(rule, code));
    else if (matches(rule, input)) found("input");
  }
  return findings;
}

const isExecuted = ({ source }: Finding) => source === "code" || source === "hidden";

function judge(findings: Finding[]): Analysis {
  const total = (relevant: Finding[]) =>
    relevant.reduce((sum, { rule }) => sum + RULES.find(({ id }) => id === rule)!.score, 0);
  const score = total(findings.filter(isExecuted));
  const weakScore = total(findings.filter((finding) => !isExecuted(finding)));

  // Comments and program input are not executed, so alone they can only flag.
  const final = score + Math.min(weakScore, Math.max(0, BLOCK_AT - 1 - score));
  const verdict = final >= BLOCK_AT ? "block" : final >= FLAG_AT ? "flag" : "allow";
  return { verdict, score: final, findings };
}

/**
 * Looks for signs of hostile intent before a run. This is an early warning and
 * an audit trail. It can be evaded, so the microVM remains the security boundary.
 */
export const analyze = (submission: Submission): Analysis => judge(inspect(submission));

/**
 * The same for a web project. Files are read one by one, so that an open comment
 * in one cannot hide the next, and a rule counts once however many files match it.
 */
export function analyzeFiles(files: Record<string, string>): Analysis {
  const byRule = new Map<string, Finding>();
  for (const [file, code] of Object.entries(files)) {
    for (const finding of inspect({ language: "typescript", code, stdin: "", args: [] })) {
      const known = byRule.get(finding.rule);
      if (!known || (isExecuted(finding) && !isExecuted(known))) {
        byRule.set(finding.rule, { ...finding, file });
      }
    }
  }
  return judge([...byRule.values()]);
}
