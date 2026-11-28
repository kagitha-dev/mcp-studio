/**
 * The course: three chapters (server, client, host), one small step per
 * screen. This file holds what the learner has made so far and turns it into
 * a real project file for the in-browser server.
 */
import { parseProject, referencedNames, renderString, type ParseProjectResult } from "@mcp-studio/core";
import { createStore, safeStorage } from "../lib/store";

export interface CourseInput {
  name: string;
  type: "string" | "number";
  /** An example value, shown as the placeholder and used in previews. */
  example: string;
}

export interface CourseState {
  /** 1-5 are the steps of chapter 1; 6 is the "chapter done" screen. */
  step: number;
  serverName: string;
  toolName: string;
  toolDescription: string;
  inputs: CourseInput[];
  reply: string;
  /** True once the learner has run their tool successfully. */
  ran: boolean;
}

export const CHAPTER_1_STEPS = 5;
export const DONE_STEP = CHAPTER_1_STEPS + 1;
export const MAX_INPUTS = 3;

export function freshCourse(): CourseState {
  return {
    step: 1,
    serverName: "my-first-server",
    toolName: "greet",
    toolDescription: "Says hello to a person by name. Use when the user asks to greet someone.",
    inputs: [{ name: "name", type: "string", example: "Asha" }],
    reply: "Hello, {{name}}! Welcome aboard.",
    ran: false,
  };
}

const STORAGE_KEY = "mcp-studio.course.v1";

function restore(): CourseState {
  const saved = safeStorage.read<Partial<CourseState>>(STORAGE_KEY);
  const base = freshCourse();
  if (!saved || typeof saved !== "object" || !Array.isArray(saved.inputs)) return base;
  const merged = { ...base, ...saved };
  merged.step = Math.min(Math.max(Number(merged.step) || 1, 1), DONE_STEP);
  return merged;
}

export const course = createStore<CourseState>(restore());
course.subscribe(() => safeStorage.write(STORAGE_KEY, course.get()));

export function update(patch: Partial<CourseState>) {
  // Any change to the server means the last test run no longer proves it works.
  const touchesServer = Object.keys(patch).some((key) => key !== "step" && key !== "ran");
  course.set((prev) => ({ ...prev, ...(touchesServer ? { ran: false } : {}), ...patch }));
}

export function goTo(step: number) {
  update({ step: Math.min(Math.max(step, 1), DONE_STEP) });
  globalThis.scrollTo?.({ top: 0 });
}

export function startOver() {
  course.set(freshCourse());
}

/** Server names: letters, digits and hyphens, so they are safe everywhere. */
export function serverSlug(text: string): string {
  return text
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9_.-]/g, "")
    .slice(0, 40);
}

/** Tool and input names: letters, digits and underscores, starting with a letter. */
export function identifier(text: string): string {
  return text
    .replace(/[\s-]+/g, "_")
    .replace(/[^A-Za-z0-9_]/g, "")
    .replace(/^[0-9_]+/, "")
    .slice(0, 40);
}

/** Words that mean something in Python or Java, so they can't name a tool or an input in exported code. */
const RESERVED = new Set(
  "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case mcp abstract boolean byte catch char const default do double enum extends final float goto implements instanceof int interface long native new package private protected public short static strictfp super switch synchronized this throw throws transient void volatile var record true false null".split(" "),
);
const reserved = (name: string) => (RESERVED.has(name) ? `"${name}" is a word that code already uses. Pick a different name.` : null);

/** What stops the learner from moving past a step, in plain words. Null when all is well. */
export function problem(state: CourseState, step: number): string | null {
  if (step === 1 && !state.serverName) return "Give your server a name first.";
  if (step === 2) {
    if (!state.toolName) return "Give the tool a name first.";
    if (reserved(state.toolName)) return reserved(state.toolName);
    if (state.toolDescription.trim().length < 10) return "Describe what the tool does in a few words.";
  }
  if (step === 3) {
    if (state.inputs.some((input) => !input.name)) return "Every input needs a name.";
    const names = state.inputs.map((input) => input.name);
    const taken = names.map(reserved).find(Boolean);
    if (taken) return taken;
    if (new Set(names).size !== names.length) return "Two inputs have the same name.";
  }
  if (step === 4) {
    if (!state.reply.trim()) return "Write what your tool should reply.";
    const known = new Set(state.inputs.map((input) => input.name));
    const unknown = referencedNames(state.reply).find((name) => !known.has(name));
    if (unknown) return `Your reply uses {{${unknown}}}, but your tool has no input called "${unknown}".`;
  }
  return null;
}

/** The learner's server as a real MCP Studio project file. */
export function buildProject(state: CourseState): ParseProjectResult {
  return parseProject({
    formatVersion: 1,
    server: { name: state.serverName, version: "0.1.0" },
    tools: [
      {
        name: state.toolName,
        description: state.toolDescription.trim(),
        inputs: state.inputs.map((input) => ({
          name: input.name,
          type: input.type,
          required: true,
          ...(input.example ? { description: `For example: ${input.example}` } : {}),
        })),
        action: { type: "template", text: state.reply },
      },
    ],
  });
}

/** Turns what was typed into the form into the arguments the tool receives. */
export function toArguments(inputs: CourseInput[], values: Record<string, string>): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const input of inputs) {
    const raw = (values[input.name] ?? "").trim();
    if (raw === "") continue;
    args[input.name] = input.type === "number" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
  }
  return args;
}

/** The reply with example values filled in, for the live preview. */
export function previewReply(state: CourseState): string {
  const context: Record<string, unknown> = {};
  for (const input of state.inputs) context[input.name] = input.example || (input.type === "number" ? 3 : input.name);
  try {
    return renderString(state.reply, context);
  } catch {
    return state.reply;
  }
}
