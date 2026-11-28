/**
 * Palette actions and the runtime-only settings blueprints need. Secrets and
 * folder access never go into the project file or localStorage.
 */
import { blueprint, blueprintProject, type BlueprintId } from "../lib/blueprints";
import { SPEC } from "../lib/spec";
import { createStore } from "../lib/store";
import { learner } from "../runtime/instances";
import { wireLog } from "../runtime/runtime";
import { actions, studio } from "./studio";

export interface RuntimeSettings {
  githubToken: string;
  folderName: string | null;
}

const SESSION_KEY = "mcp-studio:github-token";

function readToken(): string {
  try {
    return sessionStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

export const runtimeSettings = createStore<RuntimeSettings>({ githubToken: readToken(), folderName: null });

/** Pushes the current secrets into the learner's worker. Call once at start-up. */
export function applySecrets() {
  const token = runtimeSettings.get().githubToken;
  return learner().configure({ secrets: token ? { GITHUB_TOKEN: token } : {} });
}

export async function setGithubToken(token: string) {
  runtimeSettings.set((s) => ({ ...s, githubToken: token }));
  try {
    if (token) sessionStorage.setItem(SESSION_KEY, token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable: keep it in memory */
  }
  await applySecrets();
}

export const canGrantFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

export async function grantFolder() {
  const picker = (window as unknown as { showDirectoryPicker(o?: { mode: string }): Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  const handle = await picker({ mode: "read" });
  await learner().configure({ folder: handle });
  runtimeSettings.set((s) => ({ ...s, folderName: handle.name }));
  actions.say({
    did: `shared the folder “${handle.name}” with your server, read-only.`,
    wire: "nothing yet. File tools now read that folder; their definitions did not change, so tools/list is the same.",
    why: "The host decides what a server may touch. A folder grant is that decision, made by you, outside the protocol.",
  });
}

export async function useSampleFiles() {
  await learner().configure({ folder: null });
  runtimeSettings.set((s) => ({ ...s, folderName: null }));
}

export async function resetDatabase() {
  await learner().configure({ resetDatabase: true });
  actions.say({
    did: "reset the sample shop database.",
    wire: "nothing: the database lives inside your server, not in the protocol.",
    why: "State that matters belongs to the server or an outside system. The protocol itself carries no session.",
  });
}

export function loadBlueprint(id: BlueprintId, { confirm = true } = {}) {
  const { project } = studio.get();
  if (confirm && project.tools.length > 0 && !window.confirm(`Replace your current project with the ${blueprint(id).title} blueprint? Download it first from Export code if you want to keep it.`)) {
    return false;
  }
  if (id === "database") void learner().configure({ resetDatabase: true });
  actions.replaceProject(blueprintProject(id), { id, sinceSeq: wireLog.get().at(-1)?.seq ?? 0 });
  actions.goToStep(5);
  const bp = blueprint(id);
  actions.say({
    did: `loaded the ${bp.title} blueprint.`,
    wire: "the studio reloaded your server and sent tools/list: the stage shows the new tools.",
    why: `It teaches: ${bp.teaches.join(", ").toLowerCase()}. Work through the four tasks: run, watch, extend, fix.`,
    spec: SPEC.tools,
  });
  return true;
}
