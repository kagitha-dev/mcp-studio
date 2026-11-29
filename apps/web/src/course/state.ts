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

/** A tool added after chapter 1: one the learner wrote, or the weather tool that fetches real data. */
export interface CourseTool {
  name: string;
  description: string;
  inputs: CourseInput[];
  /** What the tool replies. The weather tool's reply comes from the internet, so this is unused there. */
  reply: string;
  /** Something a person might type that this tool can help with. Used in chapter 3. */
  ask: string;
  kind?: "weather";
}

/** Bumped when the shape of saved progress changes. */
const SAVE_VERSION = 3;

export interface CourseState {
  v: number;
  /** 1-5 are the steps of chapter 1; 6 is the "chapter done" screen. */
  step: number;
  serverName: string;
  toolName: string;
  toolDescription: string;
  inputs: CourseInput[];
  reply: string;
  /** True once the learner has run their tool successfully. */
  ran: boolean;
  /** Chapter 2. Steps 1-5, then 6 is its "chapter done" screen. */
  clientName: string;
  clientStep: number;
  /** The kinds of message the learner's client has sent so far. */
  clientSent: string[];
  /** Chapter 3. Steps 1-7, then 8 is its "chapter done" screen. */
  hostName: string;
  hostStep: number;
  hostConnected: boolean;
  /** Something a person might type that the learner's tool can help with. */
  ask: string;
  /** True once the learner, playing the model, has made both choices correctly. */
  hostChose: boolean;
  /** The inputs the learner filled in as the model, and what the server sent back. */
  hostArgs: Record<string, string>;
  hostResult: string;
  /** The reply to the person, written by the learner as the model. */
  hostAnswer: string;
  /** Tools added after chapter 1, on top of the first one. */
  extraTools: CourseTool[];
  /** The "fetch real data" extra. Steps 1-3, then 4 is its done screen. */
  dataStep: number;
  /** True once the weather tool has answered with real data. */
  weatherRan: boolean;
  /** The ready-made servers in "Real servers" the learner has gone through. */
  seenServers: string[];
}

export const CHAPTER_1_STEPS = 5;
export const DONE_STEP = CHAPTER_1_STEPS + 1;
export const MAX_INPUTS = 3;
export const CHAPTER_2_STEPS = 6;
export const CLIENT_DONE_STEP = CHAPTER_2_STEPS + 1;
export const CHAPTER_3_STEPS = 7;
export const HOST_DONE_STEP = CHAPTER_3_STEPS + 1;
export const DATA_STEPS = 3;
export const DATA_DONE_STEP = DATA_STEPS + 1;
/** Tools the learner can write themselves, counting the first one. The weather tool is on top of this. */
export const MAX_OWN_TOOLS = 3;

export function freshCourse(): CourseState {
  return {
    v: SAVE_VERSION,
    step: 1,
    serverName: "my-first-server",
    toolName: "greet",
    toolDescription: "Says hello to a person by name. Use when the user asks to greet someone.",
    inputs: [{ name: "name", type: "string", example: "Asha" }],
    reply: "Hello, {{name}}! Welcome aboard.",
    ran: false,
    clientName: "my-first-client",
    clientStep: 1,
    clientSent: [],
    hostName: "my-first-app",
    hostStep: 1,
    hostConnected: false,
    ask: "Please say hello to Ravi.",
    hostChose: false,
    hostArgs: {},
    hostResult: "",
    hostAnswer: "",
    extraTools: [],
    dataStep: 1,
    weatherRan: false,
    seenServers: [],
  };
}

const STORAGE_KEY = "mcp-studio.course.v1";

function restore(): CourseState {
  const saved = safeStorage.read<Partial<CourseState>>(STORAGE_KEY);
  const base = freshCourse();
  if (!saved || typeof saved !== "object" || !Array.isArray(saved.inputs)) return base;
  const merged = { ...base, ...saved, v: SAVE_VERSION };
  // Version 1 had five steps in chapter 2. Someone who finished it then has still finished it.
  if ((saved.v ?? 1) < 2 && Number(saved.clientStep) >= 6) merged.clientStep = CLIENT_DONE_STEP;
  merged.step = Math.min(Math.max(Number(merged.step) || 1, 1), DONE_STEP);
  merged.clientStep = Math.min(Math.max(Number(merged.clientStep) || 1, 1), CLIENT_DONE_STEP);
  if (!Array.isArray(merged.clientSent)) merged.clientSent = [];
  merged.hostStep = Math.min(Math.max(Number(merged.hostStep) || 1, 1), HOST_DONE_STEP);
  if (!merged.hostArgs || typeof merged.hostArgs !== "object") merged.hostArgs = {};
  merged.extraTools = Array.isArray(merged.extraTools) ? merged.extraTools.filter((tool) => tool && typeof tool.name === "string" && Array.isArray(tool.inputs)) : [];
  merged.seenServers = Array.isArray(merged.seenServers) ? merged.seenServers.filter((id) => typeof id === "string") : [];
  merged.dataStep = Math.min(Math.max(Number(merged.dataStep) || 1, 1), DATA_DONE_STEP);
  return merged;
}

export const course = createStore<CourseState>(restore());
course.subscribe(() => safeStorage.write(STORAGE_KEY, course.get()));

const NOT_THE_SERVER = new Set(["v", "step", "ran", "clientName", "clientStep", "clientSent", "hostName", "hostStep", "hostConnected", "ask", "hostChose", "hostArgs", "hostResult", "hostAnswer", "extraTools", "dataStep", "weatherRan", "seenServers"]);

export function update(patch: Partial<CourseState>) {
  // Any change to the server means the last test run no longer proves it works.
  const touchesServer = Object.keys(patch).some((key) => !NOT_THE_SERVER.has(key));
  course.set((prev) => ({ ...prev, ...(touchesServer ? { ran: false } : {}), ...patch }));
}

export function goTo(step: number) {
  update({ step: Math.min(Math.max(step, 1), DONE_STEP) });
  globalThis.scrollTo?.({ top: 0 });
}

export function goToClient(step: number) {
  update({ clientStep: Math.min(Math.max(step, 1), CLIENT_DONE_STEP) });
  globalThis.scrollTo?.({ top: 0 });
}

export function markSent(method: string) {
  const sent = course.get().clientSent;
  if (!sent.includes(method)) update({ clientSent: [...sent, method] });
}

/** Chapter 2 opens once the learner has a working server. */
export function clientUnlocked(state: CourseState): boolean {
  return state.step >= DONE_STEP;
}

/** What stops the learner from moving past a chapter 2 step. Null when all is well. */
export function clientProblem(state: CourseState, step: number): string | null {
  if (step === 1 && !state.clientName) return "Give your client a name first.";
  if (step === 2 && !state.clientSent.includes("server/discover")) return "Send the message first.";
  if (step === 3 && !state.clientSent.includes("tools/list")) return "Send the message first.";
  if (step === 5 && !state.clientSent.includes("tools/call")) return "Send the message first.";
  if (step === 6 && !state.clientSent.includes("error")) return "Send the message first.";
  return null;
}

export function goToHost(step: number) {
  update({ hostStep: Math.min(Math.max(step, 1), HOST_DONE_STEP) });
  globalThis.scrollTo?.({ top: 0 });
}

/** Chapter 3 opens once the learner has a client. */
export function hostUnlocked(state: CourseState): boolean {
  return clientUnlocked(state) && state.clientStep >= CLIENT_DONE_STEP;
}

/** What stops the learner from moving past a chapter 3 step. Null when all is well. */
export function hostProblem(state: CourseState, step: number): string | null {
  if (step === 1 && !state.hostName.trim()) return "Give your AI app a name first.";
  if (step === 2 && !state.hostConnected) return "Connect your server first.";
  if (step === 3 && state.ask.trim().length < 3) return "Write something a person might ask.";
  if (step === 4 && !state.hostChose) return "Make both choices first.";
  if (step === 5 && !state.hostResult) return "Send the message first.";
  if (step === 6 && !state.hostAnswer.trim()) return "Write a reply for the person.";
  return null;
}

export function goToData(step: number) {
  update({ dataStep: Math.min(Math.max(step, 1), DATA_DONE_STEP) });
  globalThis.scrollTo?.({ top: 0 });
}

/** What stops the learner from moving past a "real data" step. Null when all is well. */
export function dataProblem(state: CourseState, step: number): string | null {
  if (step === 2 && !hasWeather(state)) return "Add the tool to your server first.";
  if (step === 3 && !state.weatherRan) return "Run the tool first.";
  return null;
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
  "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case mcp json urlencode urlopen abstract boolean byte catch char const default do double enum extends final float goto implements instanceof int interface long native new package private protected public short static strictfp super switch synchronized this throw throws transient void volatile var record true false null".split(" "),
);
const reserved = (name: string) => (RESERVED.has(name) ? `"${name}" is a word that code already uses. Pick a different name.` : null);

/** What stops the learner from moving past a step, in plain words. Null when all is well. */
export function problem(state: CourseState, step: number): string | null {
  if (step === 1 && !state.serverName) return "Give your server a name first.";
  if (step === 2) {
    if (!state.toolName) return "Give the tool a name first.";
    if (reserved(state.toolName)) return reserved(state.toolName);
    if (state.extraTools.some((tool) => tool.name === state.toolName)) return `Your server already has a tool called "${state.toolName}". Pick a different name.`;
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

/** The first tool, from chapter 1, in the same shape as the ones added later. */
export function mainTool(state: CourseState): CourseTool {
  return { name: state.toolName, description: state.toolDescription, inputs: state.inputs, reply: state.reply, ask: state.ask };
}

/** Every tool on the learner's server, the first one first. */
export function allTools(state: CourseState): CourseTool[] {
  return [mainTool(state), ...state.extraTools];
}

export function hasWeather(state: CourseState): boolean {
  return state.extraTools.some((tool) => tool.kind === "weather");
}

/** The tools the learner wrote themselves, without the weather tool. */
export function ownTools(state: CourseState): CourseTool[] {
  return allTools(state).filter((tool) => !tool.kind);
}

/** The two addresses the weather tool asks. Free, with no sign-up: https://open-meteo.com */
export const WEATHER = {
  findPlace: "https://geocoding-api.open-meteo.com/v1/search",
  forecast: "https://api.open-meteo.com/v1/forecast",
  notFound: "I couldn't find a place called {{city}}.",
  reply: "It is {{response.current.temperature_2m}}°C in {{city}} right now, with wind at {{response.current.wind_speed_10m}} km/h.",
} as const;

/** A ready-made tool that asks a weather service on the internet. */
export function weatherTool(taken: string[]): CourseTool {
  return {
    name: taken.includes("get_weather") ? "get_live_weather" : "get_weather",
    description: "Gets the current temperature and wind for a city. Use when the user asks about the weather somewhere.",
    inputs: [{ name: "city", type: "string", example: "Pune" }],
    reply: "",
    ask: "What's the weather like in Pune right now?",
    kind: "weather",
  };
}

/** What is wrong with a tool the learner is adding, in plain words. Null when all is well. */
export function toolProblem(tool: CourseTool, otherNames: string[]): string | null {
  if (!tool.name) return "Give the tool a name first.";
  if (reserved(tool.name)) return reserved(tool.name);
  if (otherNames.includes(tool.name)) return `Your server already has a tool called "${tool.name}". Pick a different name.`;
  if (tool.description.trim().length < 10) return "Describe what the tool does in a few words.";
  if (tool.inputs.some((input) => !input.name)) return "Every input needs a name.";
  const names = tool.inputs.map((input) => input.name);
  const taken = names.map(reserved).find(Boolean);
  if (taken) return taken;
  if (new Set(names).size !== names.length) return "Two inputs have the same name.";
  if (!tool.reply.trim()) return "Write what your tool should reply.";
  const unknown = referencedNames(tool.reply).find((name) => !names.includes(name));
  if (unknown) return `Your reply uses {{${unknown}}}, but your tool has no input called "${unknown}".`;
  return null;
}

function projectTool(tool: CourseTool) {
  return {
    name: tool.name,
    description: tool.description.trim(),
    inputs: tool.inputs.map((input) => ({
      name: input.name,
      type: input.type,
      required: true,
      ...(input.example ? { description: `For example: ${input.example}` } : {}),
    })),
    action:
      tool.kind === "weather"
        ? {
            type: "http",
            lookup: { url: `${WEATHER.findPlace}?name={{city | url}}&count=1`, path: "results.0", notFound: WEATHER.notFound },
            url: `${WEATHER.forecast}?latitude={{lookup.latitude}}&longitude={{lookup.longitude}}&current=temperature_2m,wind_speed_10m`,
            text: WEATHER.reply,
          }
        : { type: "template", text: tool.reply },
  };
}

/** The learner's server as a real MCP Studio project file. */
export function buildProject(state: CourseState, alsoWith: CourseTool[] = []): ParseProjectResult {
  return parseProject({
    formatVersion: 1,
    server: { name: state.serverName, version: "0.1.0" },
    tools: [...allTools(state), ...alsoWith].map(projectTool),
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
export function previewReply(state: Pick<CourseTool, "inputs" | "reply">): string {
  const context: Record<string, unknown> = {};
  for (const input of state.inputs) context[input.name] = input.example || (input.type === "number" ? 3 : input.name);
  try {
    return renderString(state.reply, context);
  } catch {
    return state.reply;
  }
}
