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

/** The details of a GitHub project the learner's tool can send back. The name is always sent. */
export type RepoField = "language" | "stars" | "description" | "link";

/** A tool on the learner's server: one that fills in a sentence, or one that fetches real data (GitHub projects, the weather). */
export interface CourseTool {
  name: string;
  description: string;
  inputs: CourseInput[];
  /** What the tool replies. The weather tool's reply comes from the internet, so this is unused there. */
  reply: string;
  /** Something a person might type that this tool can help with. Used in chapter 3. */
  ask: string;
  kind?: "weather" | "github";
  /** For the GitHub tool: which details of each project it sends back. */
  fields?: RepoField[];
}

/** Bumped when the shape of saved progress changes. */
const SAVE_VERSION = 4;

export interface CourseState {
  v: number;
  /** False until the learner has been through (or skipped) the opener that shows an AI app with and without a server. */
  opened: boolean;
  /** 1-6 are the steps of chapter 1; 7 is the "chapter done" screen. */
  step: number;
  serverName: string;
  toolName: string;
  toolDescription: string;
  inputs: CourseInput[];
  /** Where the first tool gets its answer: it asks GitHub, or it fills in a fixed sentence. */
  source: "github" | "sentence";
  /** For "github": which details of each project the tool sends back. */
  fields: RepoField[];
  /** For "sentence": what the tool replies. */
  reply: string;
  /** True once the learner has run their tool successfully. */
  ran: boolean;
  /** True once the learner has seen that a vague description leaves the tool unused. */
  sawVague: boolean;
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

export const CHAPTER_1_STEPS = 6;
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

/** The details the learner can tick, with the field GitHub calls each one and how it reads in a line. */
export const REPO_FIELDS: { id: RepoField; label: string; api: string; line: string }[] = [
  { id: "language", label: "Language", api: "language", line: "{{item.language | dash}}" },
  { id: "stars", label: "Stars", api: "stargazers_count", line: "stars: {{item.stargazers_count}}" },
  { id: "description", label: "What it is about", api: "description", line: "{{item.description | dash}}" },
  { id: "link", label: "Link", api: "html_url", line: "{{item.html_url}}" },
];

/** The first tool the course suggests: it lists a person's public projects on GitHub. */
export const GITHUB_START = {
  toolName: "list_repos",
  toolDescription: "Lists the public projects of a GitHub user. Use when the user asks what someone has on GitHub.",
  inputs: [{ name: "username", type: "string", example: "kagitha-dev" }] as CourseInput[],
  source: "github",
  fields: ["language", "stars", "description"] as RepoField[],
  reply: "I would list the projects of {{username}} here.",
  ask: "What projects does kagitha-dev have on GitHub?",
} as const;

/** The smallest possible tool, for a learner who wants to start simpler. */
export const GREETING_START = {
  toolName: "greet",
  toolDescription: "Says hello to a person by name. Use when the user asks to greet someone.",
  inputs: [{ name: "name", type: "string", example: "Asha" }] as CourseInput[],
  source: "sentence",
  fields: GITHUB_START.fields,
  reply: "Hello, {{name}}! Welcome aboard.",
  ask: "Please say hello to Ravi.",
} as const;

/** The request a person might type for the GitHub tool, about a given user. */
export const githubAsk = (username: string) => `What projects does ${username} have on GitHub?`;

export function freshCourse(): CourseState {
  return {
    v: SAVE_VERSION,
    opened: false,
    step: 1,
    serverName: "my-first-server",
    toolName: GITHUB_START.toolName,
    toolDescription: GITHUB_START.toolDescription,
    inputs: GITHUB_START.inputs.map((input) => ({ ...input })),
    source: GITHUB_START.source,
    fields: [...GITHUB_START.fields],
    reply: GITHUB_START.reply,
    ran: false,
    sawVague: false,
    clientName: "my-first-client",
    clientStep: 1,
    clientSent: [],
    hostName: "my-first-app",
    hostStep: 1,
    hostConnected: false,
    ask: GITHUB_START.ask,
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
  return restoreFrom(safeStorage.read<Partial<CourseState>>(STORAGE_KEY));
}

/** Turns saved progress, from this version of the course or an older one, into the course as it is now. */
export function restoreFrom(saved: Partial<CourseState> | null | undefined): CourseState {
  const base = freshCourse();
  if (!saved || typeof saved !== "object" || !Array.isArray(saved.inputs)) return base;
  const from = saved.v ?? 1;
  // Before version 4 the first tool was always a sentence, chapter 1 had five steps and there was no opener.
  // Someone who had not started yet gets the new course; anyone else keeps what they made.
  if (from < 4 && (Number(saved.step) || 1) <= 1 && !saved.ran) return base;
  const merged = { ...base, ...saved, v: SAVE_VERSION };
  if (from < 4) {
    merged.source = "sentence";
    merged.fields = [...GITHUB_START.fields];
    merged.opened = true;
    if (Number(saved.step) >= 6) merged.step = DONE_STEP;
    merged.sawVague = Number(saved.step) >= 6;
  }
  if (merged.source !== "github" && merged.source !== "sentence") merged.source = "sentence";
  merged.fields = Array.isArray(merged.fields) ? REPO_FIELDS.map((field) => field.id).filter((id) => merged.fields.includes(id)) : [...GITHUB_START.fields];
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

const NOT_THE_SERVER = new Set(["v", "opened", "sawVague", "step", "ran", "clientName", "clientStep", "clientSent", "hostName", "hostStep", "hostConnected", "ask", "hostChose", "hostArgs", "hostResult", "hostAnswer", "extraTools", "dataStep", "weatherRan", "seenServers"]);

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
  "False None True quote and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case mcp json urlencode urlopen abstract boolean byte catch char const default do double enum extends final float goto implements instanceof int interface long native new package private protected public short static strictfp super switch synchronized this throw throws transient void volatile var record true false null".split(" "),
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
  if (step === 4 && state.source === "github") {
    if (!state.inputs.some((input) => input.name === "username" && input.type === "string")) return 'To ask GitHub, your tool needs a text input called "username". Go back a step and add it, or pick a fixed sentence.';
  }
  if (step === 4 && state.source === "sentence") {
    if (!state.reply.trim()) return "Write what your tool should reply.";
    const known = new Set(state.inputs.map((input) => input.name));
    const unknown = referencedNames(state.reply).find((name) => !known.has(name));
    if (unknown) return `Your reply uses {{${unknown}}}, but your tool has no input called "${unknown}".`;
  }
  if (step === 5 && !state.ran) return "Send it to your server first.";
  if (step === 6 && !state.sawVague) return "Make your choice first.";
  return null;
}

/** Starts the first tool again as the GitHub tool or the greeting tool. */
export function startWith(start: typeof GITHUB_START | typeof GREETING_START) {
  update({ toolName: start.toolName, toolDescription: start.toolDescription, inputs: start.inputs.map((input) => ({ ...input })), source: start.source, fields: [...start.fields], reply: start.reply, ask: start.ask });
}

/** The first tool, from chapter 1, in the same shape as the ones added later. */
export function mainTool(state: CourseState): CourseTool {
  const tool: CourseTool = { name: state.toolName, description: state.toolDescription, inputs: state.inputs, reply: state.reply, ask: state.ask };
  return state.source === "github" ? { ...tool, kind: "github", fields: state.fields } : tool;
}

/** Every tool on the learner's server, the first one first. */
export function allTools(state: CourseState): CourseTool[] {
  return [mainTool(state), ...state.extraTools];
}

export function hasWeather(state: CourseState): boolean {
  return state.extraTools.some((tool) => tool.kind === "weather");
}

/** The tools the learner wrote themselves, without the weather tool. The first tool always counts. */
export function ownTools(state: CourseState): CourseTool[] {
  return allTools(state).filter((tool, index) => index === 0 || !tool.kind);
}

/** The outside services the learner's tools ask, in plain words. Empty when every tool fills in a sentence. */
export function outsideServices(state: CourseState): string[] {
  const kinds = allTools(state).map((tool) => tool.kind);
  return [...(kinds.includes("github") ? ["GitHub"] : []), ...(kinds.includes("weather") ? ["Today's weather"] : [])];
}

/**
 * The address the GitHub tool asks, and how it writes its reply: one line for
 * each project. Public, with no sign-in; about 60 questions an hour from one
 * internet connection. https://docs.github.com/en/rest/repos/repos
 */
export const GITHUB = {
  url: "https://api.github.com/users/{{username | url}}/repos?sort=updated&per_page=10",
  heading: "Projects by {{username}} on GitHub, most recently updated first:",
  empty: "{{username}} has no public projects on GitHub.",
} as const;

const chosen = (fields: RepoField[]) => REPO_FIELDS.filter((field) => fields.includes(field.id));

/** The line written for each project: its name, then the details the learner ticked. */
export function repoLine(fields: RepoField[]): string {
  return ["{{item.name}}", ...chosen(fields).map((field) => field.line)].join(" | ");
}

/** The GitHub tool's action in the project file. */
export function githubAction(fields: RepoField[]) {
  return {
    type: "http",
    url: GITHUB.url,
    headers: { Accept: "application/vnd.github+json" },
    shape: { fields: ["name", ...chosen(fields).map((field) => field.api)], limit: 10 },
    each: repoLine(fields),
    text: `${GITHUB.heading}\n{{list}}`,
    empty: GITHUB.empty,
  };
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
      tool.kind === "github"
        ? githubAction(tool.fields ?? [])
        : tool.kind === "weather"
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
