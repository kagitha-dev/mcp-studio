/**
 * Tool-quality linter: scores what the model reads (name, description,
 * inputs) and gives concrete suggestions.
 */
import type { Tool } from "@mcp-studio/core";

export type LintLevel = "good" | "ok" | "poor";

export interface LintFinding {
  level: "warn" | "tip";
  message: string;
}

export interface LintReport {
  level: LintLevel;
  label: string;
  findings: LintFinding[];
}

const VAGUE = /\b(stuff|things?|misc|various|handles?|does|helper|utility|data)\b/i;
const WHEN = /\b(use (this )?when|use it when|when the user|use for|call this|use to)\b/i;

export function lintTool(tool: Pick<Tool, "name" | "description" | "inputs"> & Partial<Pick<Tool, "action" | "annotations">>): LintReport {
  const findings: LintFinding[] = [];
  const description = tool.description.trim();

  const writes = tool.action?.type === "sql" ? tool.action.allowWrites : false;
  if (writes && tool.annotations?.readOnlyHint) {
    findings.push({ level: "warn", message: "readOnlyHint says this tool is safe, but it can write. Hosts trust hints to decide when to ask the user." });
  }
  if (writes && tool.action?.type === "sql" && tool.action.queryFrom) {
    findings.push({ level: "warn", message: "The model writes the SQL and writes are allowed: one bad call can delete data." });
  }

  if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(tool.name)) {
    findings.push({ level: "tip", message: "Names read best as lowercase verb_noun, like get_forecast." });
  } else if (!tool.name.includes("_")) {
    findings.push({ level: "tip", message: `Add a verb: "${tool.name}" says what, not what it does (try get_${tool.name}).` });
  }

  if (description.length === 0) {
    findings.push({ level: "warn", message: "No description. The model cannot know when to use this tool." });
  } else {
    if (description.length < 30) findings.push({ level: "warn", message: "Too short. Say what the tool returns and when to use it." });
    if (description.length > 600) findings.push({ level: "tip", message: "Long descriptions cost the model attention. Keep the essentials." });
    if (/^(this|a|the) tool\b/i.test(description)) {
      findings.push({ level: "tip", message: 'Start with a verb ("Get…", "Search…") instead of "This tool…".' });
    }
    if (!WHEN.test(description)) {
      findings.push({ level: "warn", message: 'Say when to use it, e.g. "Use when the user asks about…".' });
    }
    const vague = VAGUE.exec(description);
    if (vague) findings.push({ level: "tip", message: `"${vague[0]}" is vague. Name the actual thing the tool works with.` });
  }

  const undocumented = tool.inputs.filter((i) => !i.description?.trim());
  if (undocumented.length > 0) {
    findings.push({
      level: "tip",
      message: `Describe ${undocumented.map((i) => i.name).join(", ")}: the model fills inputs from their descriptions.`,
    });
  }

  const warns = findings.filter((f) => f.level === "warn").length;
  const level: LintLevel = warns === 0 && findings.length <= 1 ? "good" : warns <= 1 ? "ok" : "poor";
  const label = level === "good" ? "clear to a model" : level === "ok" ? "could be clearer" : "too vague for a model";
  return { level, label, findings };
}
