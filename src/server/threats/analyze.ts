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
};

export type Analysis = { verdict: Verdict; score: number; findings: Finding[] };

type Submission = { language: LanguageId; code: string; stdin: string; args: string[] };

const matches = (rule: Rule, text: string) => rule.patterns.every((pattern) => pattern.test(text));

function lineOf(rule: Rule, text: string): number {
  const index = rule.patterns.at(-1)!.exec(text)?.index ?? 0;
  return text.slice(0, index).split("\n").length;
}

/**
 * Looks for signs of hostile intent before a run. This is an early warning and
 * an audit trail. It can be evaded, so the microVM remains the security boundary.
 */
export function analyze({ language, code, stdin, args }: Submission): Analysis {
  const active = stripComments(code, language);
  const hidden = decodeHidden(active);
  const input = [stdin, ...args].join("\n");

  const findings: Finding[] = [];
  let score = 0;
  let weakScore = 0;

  for (const rule of RULES) {
    const found = (source: Finding["source"], line?: number) =>
      findings.push({
        rule: rule.id,
        category: rule.category,
        title: rule.title,
        source,
        ...(line && { line }),
      });

    if (matches(rule, active)) {
      found("code", lineOf(rule, active));
      score += rule.score;
    } else if (hidden && matches(rule, `${active}\n${hidden}`)) {
      found("hidden");
      score += rule.score;
    } else if (matches(rule, code)) {
      found("comment", lineOf(rule, code));
      weakScore += rule.score;
    } else if (matches(rule, input)) {
      found("input");
      weakScore += rule.score;
    }
  }

  // Comments and program input are not executed, so alone they can only flag.
  const total = score + Math.min(weakScore, Math.max(0, BLOCK_AT - 1 - score));
  const verdict = total >= BLOCK_AT ? "block" : total >= FLAG_AT ? "flag" : "allow";
  return { verdict, score: total, findings };
}
