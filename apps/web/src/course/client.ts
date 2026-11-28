/**
 * The learner's client: sends real 2026-07-28 requests to their own server,
 * signed with the client name they chose.
 */
import { buildRequest, META, type JsonRpcRequest } from "@mcp-studio/core";
import { learner } from "../runtime/instances";
import type { Exchange, Runtime } from "../runtime/runtime";
import { buildProject, type CourseState } from "./state";

export const CLIENT_VERSION = "0.1.0";

export async function sendAsClient(state: CourseState, method: string, params: Record<string, unknown> = {}, runtime: Runtime = learner()): Promise<Exchange> {
  const built = buildProject(state);
  if (!built.ok) throw new Error(built.issues[0]?.message ?? "Your server isn't valid yet. Go back to chapter 1 and check each step.");
  await runtime.load(built.project, state.serverName);
  return runtime.send(method, params, "studio", { clientInfo: { name: state.clientName, version: CLIENT_VERSION } });
}

/** The same request the client sends, without sending it: for the "look inside" step. */
export function sampleRequest(state: CourseState, method: string): JsonRpcRequest {
  return buildRequest(method, {}, { id: 2, clientInfo: { name: state.clientName, version: CLIENT_VERSION } });
}

export interface ToolSeen {
  name: string;
  description: string;
  inputs: { name: string; type: string; hint: string; required: boolean }[];
}

/** A tools/list result, reduced to what the course shows. */
export function toolsSeen(result: Record<string, any> | undefined): ToolSeen[] {
  const tools = Array.isArray(result?.tools) ? result.tools : [];
  return tools.map((tool: any) => {
    const properties = (tool?.inputSchema?.properties ?? {}) as Record<string, { type?: string; description?: string }>;
    const required: string[] = Array.isArray(tool?.inputSchema?.required) ? tool.inputSchema.required : [];
    return {
      name: String(tool?.name ?? ""),
      description: String(tool?.description ?? ""),
      inputs: Object.entries(properties).map(([name, schema]) => ({ name, type: schema?.type === "number" ? "number" : "text", hint: schema?.description ?? "", required: required.includes(name) })),
    };
  });
}

/** A server/discover result in plain words. */
export function introduction(exchange: Exchange): string {
  const result = (exchange.response.body as { result?: Record<string, any> } | null)?.result ?? {};
  const info = result._meta?.[META.serverInfo] as { name?: string; version?: string } | undefined;
  const versions: string[] = Array.isArray(result.supportedVersions) ? result.supportedVersions : [];
  const offers = Object.keys(result.capabilities ?? {});
  const who = info?.name ? `I'm ${info.name}${info.version ? `, version ${info.version}` : ""}.` : "Hello.";
  const speaks = versions.length > 0 ? ` I speak MCP ${versions.join(" and ")}.` : "";
  const has = offers.length > 0 ? ` I offer: ${offers.join(", ")}.` : " I have nothing to offer yet.";
  return who + speaks + has;
}
