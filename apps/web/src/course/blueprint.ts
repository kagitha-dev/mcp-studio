/**
 * The picture beside every step: what the learner has built so far, worked out
 * from their progress. A piece is in the picture from the step that makes it.
 */
import { CLIENT_DONE_STEP, DONE_STEP, HOST_DONE_STEP, allTools, clientUnlocked, hasWeather, hostUnlocked, outsideServices, previewReply, type CourseState } from "./state";

export type Part = "server" | "client" | "host" | "service";

export interface BlueprintTool {
  name: string;
  /** Null until the learner has reached the step that sets them. */
  inputs: string[] | null;
  reply: string | null;
  /** True for a tool that fetches its answer from an outside service. */
  real: boolean;
}

export interface Blueprint {
  server: { name: string; tools: BlueprintTool[]; working: boolean };
  /** Null until chapter 2 has started. `sent` holds the kinds of message it has carried. */
  client: { name: string; sent: string[] } | null;
  /** Null until chapter 3 has started. */
  host: { name: string; connected: boolean } | null;
  /** The person using the host, once they have something to say. */
  person: { ask: string; answer: string | null } | null;
  service: boolean;
  /** What the outside service is, e.g. "GitHub". */
  serviceName: string;
  /** One line about the newest piece. */
  news: string;
}

/** The kinds of message chapter 2 sends, in the order it sends them. */
export const MESSAGES = ["server/discover", "tools/list", "tools/call", "error"] as const;

export function blueprint(state: CourseState, part?: Part): Blueprint {
  const serverDone = state.step >= DONE_STEP;
  const first: BlueprintTool[] =
    state.step >= 2
      ? [
          {
            name: state.toolName || "…",
            inputs: state.step >= 3 ? state.inputs.map((input) => input.name).filter(Boolean) : null,
            reply: state.step >= 4 && state.source === "sentence" ? previewReply(state) : null,
            real: state.step >= 4 && state.source === "github",
          },
        ]
      : [];
  const extra: BlueprintTool[] = allTools(state)
    .slice(1)
    .map((tool) => ({
      name: tool.name,
      inputs: tool.inputs.map((input) => input.name),
      reply: tool.kind ? null : previewReply(tool),
      real: Boolean(tool.kind),
    }));

  const clientStarted = clientUnlocked(state) && (part === "client" || state.clientStep > 1);
  const hostStarted = hostUnlocked(state) && (part === "host" || state.hostStep > 1);
  const hostDone = hostStarted && state.hostStep >= HOST_DONE_STEP;
  const asked = hostStarted && state.hostStep >= 3 && state.ask.trim() !== "";

  // The first tool reaches its service from the step that sets it up; tools added later already do.
  const services = outsideServices(state).filter((name) => name !== "GitHub" || state.step >= 4 || state.extraTools.some((tool) => tool.kind === "github"));

  return {
    server: { name: state.serverName || "…", tools: [...first, ...(serverDone ? extra : [])], working: state.ran || serverDone },
    client: clientStarted ? { name: state.clientName || "…", sent: MESSAGES.filter((kind) => state.clientSent.includes(kind)) } : null,
    host: hostStarted ? { name: state.hostName.trim() || "…", connected: state.hostConnected } : null,
    person: asked ? { ask: state.ask.trim(), answer: state.hostStep >= 6 && state.hostAnswer.trim() ? state.hostAnswer.trim() : null } : null,
    service: services.length > 0,
    serviceName: services.join(" and "),
    news: news(state, part, { clientStarted, hostStarted, hostDone }),
  };
}

function news(state: CourseState, part: Part | undefined, at: { clientStarted: boolean; hostStarted: boolean; hostDone: boolean }): string {
  if (part === "service") return hasWeather(state) ? "One of your tools now asks an outside service for real data." : "An outside service has real data. None of your tools asks it yet.";
  if (part === "host" && at.hostStarted) {
    if (at.hostDone) return "That is all of MCP, and you built every piece of it.";
    if (state.hostStep >= 6) return "The answer travels back the same way, to the person.";
    if (state.hostStep >= 4) return "The model reads the request and picks a tool.";
    if (state.hostStep === 3) return "New: a person, with something to ask.";
    if (state.hostConnected) return "Connected. The model now knows your tools.";
    return "New: your AI app. Your client lives inside it, next to a model.";
  }
  if (part === "client" && at.clientStarted) {
    if (state.clientStep >= CLIENT_DONE_STEP) return "Your client is built. It can ask, and it can read an error.";
    const sent = MESSAGES.filter((kind) => state.clientSent.includes(kind)).length;
    if (sent === 0) return "New: your client. It hasn't said anything to your server yet.";
    return sent === 1 ? "Your client has sent its first message." : `Your client has sent ${sent} kinds of message.`;
  }
  if (state.step >= DONE_STEP) return "Your server is built. Next comes the piece that talks to it.";
  if (state.step === 6) return state.sawVague ? "The description is what gets your tool used." : "Same server. Would an AI still pick your tool?";
  if (state.step === 5) return state.ran ? (state.source === "github" ? "Your server asked GitHub and passed the answer back." : "Your server was asked, and it answered.") : "Everything is in place. Now someone has to ask.";
  if (state.step === 4) return state.source === "github" ? "New: your tool asks GitHub for its answer." : "New: what your tool says back.";
  if (state.step === 3) return "New: what your tool needs to know.";
  if (state.step === 2) return "New: your server has its first tool.";
  return "This is your server. It can't do anything yet.";
}
