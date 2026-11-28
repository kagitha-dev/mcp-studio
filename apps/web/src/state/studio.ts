import { parseProject, type Project, type Tool } from "@mcp-studio/core";
import { createStore, safeStorage } from "../lib/store";

export type Level = "new" | "theory" | "old";
export type Tab = "build" | "test" | "inspect";

export interface CoachNote {
  did: string;
  wire: string;
  why: string;
  spec?: string;
}

export interface StudioState {
  level: Level;
  step: number;
  completed: number[];
  tab: Tab;
  coachOpen: boolean;
  showWhatChanged: boolean;
  coach: CoachNote | null;
  project: Project;
  toolIndex: number;
  /** Selected exchange in the inspector (by sequence number). */
  selected: number | null;
  /** The blueprint whose walkthrough is active, and the wire-log position when it was loaded. */
  blueprint: { id: "hello" | "database" | "files" | "github"; sinceSeq: number } | null;
}

export const STEPS = [
  { n: 1, title: "Use before you build", short: "Use first" },
  { n: 2, title: "Be the model", short: "Be the model" },
  { n: 3, title: "Build a first tool", short: "First tool" },
  { n: 4, title: "Write the response", short: "Response" },
  { n: 5, title: "Open the palette", short: "Palette" },
  { n: 6, title: "Test", short: "Test" },
  { n: 7, title: "Inspect", short: "Inspect" },
  { n: 8, title: "Connect", short: "Connect" },
  { n: 9, title: "Export and publish", short: "Export" },
] as const;

export function starterProject(): Project {
  const parsed = parseProject({
    formatVersion: 1,
    server: {
      name: "my-first-server",
      version: "0.1.0",
      title: "My first server",
      instructions: "Tools built in MCP Studio.",
    },
  });
  if (!parsed.ok) throw new Error("starter project is invalid");
  return parsed.project;
}

export function starterTool(): Tool {
  return {
    name: "get_weather",
    description: "",
    inputs: [{ name: "city", type: "string", description: "City name, e.g. Pune", required: true }],
    errorCases: [],
    action: { type: "template", text: "It is 24°C and sunny in {{city}}." },
  };
}

const KEY = "mcp-studio:state:v1";

type Persisted = Pick<StudioState, "level" | "step" | "completed" | "coachOpen" | "project" | "toolIndex" | "showWhatChanged" | "blueprint">;

function initial(): StudioState {
  const saved = safeStorage.read<Persisted>(KEY);
  // Keep saved work even if it is mid-edit and invalid; the form shows the issues.
  const project = saved?.project && Array.isArray(saved.project.tools) && saved.project.server ? saved.project : starterProject();
  return {
    level: saved?.level ?? "new",
    step: saved?.step ?? 1,
    completed: saved?.completed ?? [],
    tab: "build",
    coachOpen: saved?.coachOpen ?? true,
    showWhatChanged: saved?.showWhatChanged ?? false,
    coach: null,
    project,
    toolIndex: Math.min(saved?.toolIndex ?? 0, Math.max(project.tools.length - 1, 0)),
    selected: null,
    // The wire log starts empty on each visit, so walkthroughs restart from 0.
    blueprint: saved?.blueprint ? { id: saved.blueprint.id, sinceSeq: 0 } : null,
  };
}

export const studio = createStore<StudioState>(initial());

studio.subscribe(() => {
  const s = studio.get();
  safeStorage.write(KEY, {
    level: s.level,
    step: s.step,
    completed: s.completed,
    coachOpen: s.coachOpen,
    project: s.project,
    toolIndex: s.toolIndex,
    showWhatChanged: s.showWhatChanged,
    blueprint: s.blueprint,
  } satisfies Persisted);
});

export const actions = {
  start(level: Level) {
    studio.set((s) => ({
      ...s,
      level,
      step: level === "theory" ? 3 : 1,
      coachOpen: level !== "theory",
      showWhatChanged: level === "old",
      tab: "build",
    }));
  },
  goToStep(step: number) {
    studio.set((s) => ({ ...s, step, tab: step === 6 ? "test" : step === 7 ? "inspect" : "build" }));
  },
  complete(step: number) {
    studio.set((s) => (s.completed.includes(step) ? s : { ...s, completed: [...s.completed, step].sort((a, b) => a - b) }));
  },
  setTab(tab: Tab) {
    studio.set((s) => ({ ...s, tab }));
  },
  say(coach: CoachNote) {
    studio.set((s) => ({ ...s, coach }));
  },
  toggleCoach() {
    studio.set((s) => ({ ...s, coachOpen: !s.coachOpen }));
  },
  setWhatChanged(show: boolean) {
    studio.set((s) => ({ ...s, showWhatChanged: show }));
  },
  select(seq: number | null) {
    studio.set((s) => ({ ...s, selected: seq }));
  },
  inspect(seq: number) {
    studio.set((s) => ({ ...s, selected: seq, tab: "inspect" }));
  },
  updateProject(update: (project: Project) => Project) {
    studio.set((s) => ({ ...s, project: update(s.project) }));
  },
  updateTool(index: number, update: (tool: Tool) => Tool) {
    studio.set((s) => ({
      ...s,
      project: { ...s.project, tools: s.project.tools.map((t, i) => (i === index ? update(t) : t)) },
    }));
  },
  addTool(tool: Tool = starterTool()) {
    studio.set((s) => {
      const names = new Set(s.project.tools.map((t) => t.name));
      let name = tool.name;
      for (let i = 2; names.has(name); i++) name = `${tool.name}_${i}`;
      const tools = [...s.project.tools, { ...tool, name }];
      return { ...s, project: { ...s.project, tools }, toolIndex: tools.length - 1 };
    });
  },
  removeTool(index: number) {
    studio.set((s) => {
      const tools = s.project.tools.filter((_, i) => i !== index);
      return { ...s, project: { ...s.project, tools }, toolIndex: Math.max(0, Math.min(s.toolIndex, tools.length - 1)) };
    });
  },
  selectTool(index: number) {
    studio.set((s) => ({ ...s, toolIndex: index }));
  },
  replaceProject(project: Project, blueprint: StudioState["blueprint"] = null) {
    studio.set((s) => ({ ...s, project, toolIndex: 0, blueprint }));
  },
  reset() {
    studio.set((s) => ({ ...s, project: starterProject(), toolIndex: 0, completed: [], step: s.level === "theory" ? 3 : 1, coach: null, blueprint: null }));
  },
};
