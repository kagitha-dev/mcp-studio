/**
 * Builds well-formed 2026-07-28 requests: the JSON-RPC body with per-request
 * `_meta`, and the Streamable HTTP headers that mirror it. The studio's
 * client, tester and inspector use this so every message on the stage is real.
 */
import { encodeHeaderValue } from "./headers.js";
import { META, NAMED_METHODS, PROTOCOL_VERSION, type Implementation, type JsonRpcId, type JsonRpcRequest } from "./protocol.js";

export const STUDIO_CLIENT_INFO: Implementation = { name: "mcp-studio", version: "0.1.0" };

export interface RequestOptions {
  id?: JsonRpcId;
  protocolVersion?: string;
  clientInfo?: Implementation | null;
  clientCapabilities?: Record<string, unknown>;
  extraMeta?: Record<string, unknown>;
}

let nextId = 1;

export function buildRequest(
  method: string,
  params: Record<string, unknown> = {},
  options: RequestOptions = {},
): JsonRpcRequest {
  const meta: Record<string, unknown> = {
    [META.protocolVersion]: options.protocolVersion ?? PROTOCOL_VERSION,
  };
  const clientInfo = options.clientInfo === undefined ? STUDIO_CLIENT_INFO : options.clientInfo;
  if (clientInfo) meta[META.clientInfo] = clientInfo;
  meta[META.clientCapabilities] = options.clientCapabilities ?? {};
  Object.assign(meta, options.extraMeta);
  return {
    jsonrpc: "2.0",
    id: options.id ?? nextId++,
    method,
    params: { ...params, _meta: meta },
  };
}

/** The headers a Streamable HTTP POST must carry for this request. */
export function buildHeaders(request: JsonRpcRequest): Record<string, string> {
  const meta = (request.params?._meta ?? {}) as Record<string, unknown>;
  const version = typeof meta[META.protocolVersion] === "string" ? (meta[META.protocolVersion] as string) : PROTOCOL_VERSION;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": version,
    "Mcp-Method": request.method,
  };
  const field = NAMED_METHODS[request.method];
  const name = field ? request.params?.[field] : undefined;
  if (typeof name === "string") headers["Mcp-Name"] = encodeHeaderValue(name);
  return headers;
}

/** Sends a request to a Streamable HTTP MCP endpoint and returns the parsed response. */
export async function sendHttp(
  endpoint: string,
  request: JsonRpcRequest,
  doFetch: typeof fetch = fetch,
): Promise<{ status: number; headers: Record<string, string>; body: unknown }> {
  const response = await doFetch(endpoint, { method: "POST", headers: buildHeaders(request), body: JSON.stringify(request) });
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => (headers[key] = value));
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* keep text (an SSE stream, or a non-MCP server) */
  }
  return { status: response.status, headers, body };
}
