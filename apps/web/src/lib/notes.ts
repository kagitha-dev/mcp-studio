/**
 * Plain-English explanations for every exchange on the wire. Used by the wire
 * log (one line each way), the inspector (full note, cause and fix) and the coach.
 */
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { SPEC } from "./spec";

export interface Explanation {
  /** One line for the outgoing request. */
  request: string;
  /** One line for the reply. */
  response: string;
  /** A short paragraph for the inspector. */
  detail: string;
  cause?: string;
  fix?: string;
  spec: string;
}

const META_VERSION = "io.modelcontextprotocol/protocolVersion";

function args(value: unknown): string {
  if (!value || typeof value !== "object") return "no arguments";
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "no arguments";
  return entries.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ");
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function seconds(ms: unknown) {
  if (typeof ms !== "number") return "";
  return ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`;
}

export function explain(exchange: Exchange): Explanation {
  const body = exchange.request.body as { params?: Record<string, any> } | null;
  const params = body && typeof body === "object" ? (body.params ?? {}) : {};
  const result = resultOf(exchange);
  const error = errorOf(exchange);

  const base = describeMethod(exchange.method, params, result);
  if (exchange.kind === "transport-error") {
    return { ...base, response: "No reply: the server could not be reached", detail: "The request never got an answer.", spec: SPEC.http };
  }
  if (error) return { ...base, ...describeError(error, exchange) };
  if (result?.isError) {
    const text = result.content?.[0]?.text ?? "";
    return {
      ...base,
      response: `Tool error: ${text}`,
      detail:
        "The call reached your tool, but the tool reported a problem. This is a normal result with isError: true, not a protocol error, so the model reads the message and can try again with better input.",
      spec: SPEC.toolErrors,
    };
  }
  if (exchange.response.status === 202) {
    return { ...base, response: "202 Accepted, no body", detail: "Notifications get no JSON-RPC response.", spec: SPEC.http };
  }
  return base;
}

function describeMethod(method: string, params: Record<string, any>, result: Record<string, any> | undefined): Explanation {
  switch (method) {
    case "server/discover":
      return {
        request: "Client asks what the server supports",
        response: result
          ? `Versions ${(result.supportedVersions ?? []).join(", ")}; ${Object.keys(result.capabilities ?? {}).join(", ") || "no features"}; server ${result._meta?.["io.modelcontextprotocol/serverInfo"]?.name ?? "unnamed"}`
          : "Server describes itself",
        detail:
          "server/discover replaces the old initialize handshake. It is optional for clients: any request can be sent directly because each one carries its own protocol version and capabilities in _meta.",
        spec: SPEC.discover,
      };
    case "tools/list": {
      const tools = (result?.tools ?? []) as { name: string }[];
      return {
        request: "Client fetches your tool definitions",
        response: result
          ? `${plural(tools.length, "tool")}${tools.length ? `: ${tools.map((t) => t.name).join(", ")}` : ""}; cache ${seconds(result.ttlMs)} (${result.cacheScope})`
          : "Tool definitions",
        detail:
          "The host shows these definitions to the model. The model never sees your code: only each tool's name, description and input schema. ttlMs and cacheScope tell the client how long it may reuse this list.",
        spec: SPEC.tools,
      };
    }
    case "tools/call": {
      const blocks = (result?.content ?? []) as unknown[];
      return {
        request: `${params.name ?? "?"}, ${args(params.arguments)}`,
        response: result
          ? `resultType: ${result.resultType}, ${plural(blocks.length, "content block")}${result.structuredContent !== undefined ? " + structured data" : ""}`
          : "Tool result",
        detail:
          "The model chose this tool and the host sent the call. Your server ran the action and returned content for the model to read. resultType 'complete' means no further round trip is needed.",
        spec: SPEC.toolResult,
      };
    }
    case "resources/list":
      return {
        request: "Client asks which resources exist",
        response: `${plural((result?.resources ?? []).length, "resource")}`,
        detail: "Resources are data the host can read and give to the model as context. The app decides when; the model does not call them.",
        spec: SPEC.resources,
      };
    case "resources/read":
      return {
        request: `Read ${params.uri ?? "?"}`,
        response: `${plural((result?.contents ?? []).length, "content item")}`,
        detail: "The host reads a resource by URI. On HTTP the URI is mirrored into the Mcp-Name header.",
        spec: SPEC.resources,
      };
    case "prompts/list":
      return {
        request: "Client asks for prompt templates",
        response: `${plural((result?.prompts ?? []).length, "prompt")}`,
        detail: "Prompts are templates the user picks, usually from a menu or slash command.",
        spec: SPEC.prompts,
      };
    case "prompts/get":
      return {
        request: `Get prompt ${params.name ?? "?"}, ${args(params.arguments)}`,
        response: `${plural((result?.messages ?? []).length, "message")}`,
        detail: "The server fills in the template and returns ready-to-send messages.",
        spec: SPEC.prompts,
      };
    default:
      return { request: method, response: "Reply", detail: "", spec: SPEC.overview };
  }
}

function describeError(error: { code: number; message: string; data?: any }, exchange: Exchange): Partial<Explanation> {
  const response = `Error ${error.code}: ${error.message}`;
  switch (error.code) {
    case -32020:
      if (exchange.method === "initialize") {
        return {
          response,
          detail:
            "This is what a 2025-era client sees. It opens with an initialize handshake and none of the headers 2026-07-28 requires, so the server rejects it at header validation, before even looking at the method.",
          cause: "A legacy client: no MCP-Protocol-Version or Mcp-Method header, and a handshake that no longer exists.",
          fix: "Drop the handshake. Send each request with the 2026-07-28 headers and params._meta; call server/discover if you want the server's details up front.",
          spec: SPEC.versioning,
        };
      }
      return {
        response,
        detail: "The HTTP headers and the JSON-RPC body disagree, or a required header is missing. Servers must reject these so that load balancers and gateways, which route on headers, can never be tricked by a different body.",
        cause: error.message,
        fix: "Send MCP-Protocol-Version and Mcp-Method on every POST, plus Mcp-Name for tools/call, resources/read and prompts/get, each matching the body exactly.",
        spec: SPEC.headerValidation,
      };
    case -32022:
      return {
        response,
        detail: `The request asked for protocol version ${error.data?.requested ?? "?"}, which this server does not speak. The error lists the versions it does support so the client can retry.`,
        cause: "Unsupported protocol version in _meta.",
        fix: `Retry with one of: ${(error.data?.supported ?? []).join(", ")}.`,
        spec: SPEC.versioning,
      };
    case -32021:
      return {
        response,
        detail: "The server needs a client capability this request did not declare.",
        fix: "Declare the capability in io.modelcontextprotocol/clientCapabilities.",
        spec: SPEC.meta,
      };
    case -32601:
      return exchange.method === "initialize"
        ? {
            response,
            detail: "This is the old way to start: an initialize handshake that set up a session. The 2026-07-28 spec removed it. There is no session; each request carries everything the server needs.",
            cause: "initialize does not exist in 2026-07-28.",
            fix: "Skip the handshake. Put the protocol version and client capabilities in params._meta on every request, or call server/discover if you want the server's details first.",
            spec: SPEC.changelog,
          }
        : {
            response,
            detail: "The server does not implement this method. Over HTTP this comes back as 404 with a JSON-RPC body, which tells the client it is talking to a modern server.",
            cause: `Unknown method ${exchange.method}.`,
            fix: "Check the method name, or check which features server/discover lists.",
            spec: SPEC.http,
          };
    case -32602: {
      const missingMeta = /_meta|protocolVersion|clientCapabilities/.test(error.message);
      return {
        response,
        detail: missingMeta
          ? "Every request must say which protocol version it uses and which client capabilities apply, inside params._meta. Without them the server cannot know how to answer, because it keeps no session."
          : "The request reached the right method but its parameters were wrong: an unknown tool or resource, or a missing argument.",
        cause: error.message,
        fix: missingMeta
          ? `Add params._meta with "${META_VERSION}" and "io.modelcontextprotocol/clientCapabilities".`
          : "Check the name or URI against tools/list, resources/list or prompts/list.",
        spec: missingMeta ? SPEC.meta : SPEC.errors,
      };
    }
    case -32700:
    case -32600:
      return {
        response,
        detail: "The body was not a single valid JSON-RPC 2.0 request.",
        fix: 'Send one JSON object with "jsonrpc": "2.0", an id, a method and params.',
        spec: SPEC.overview,
      };
    default:
      return { response, detail: error.message, spec: SPEC.errors };
  }
}
