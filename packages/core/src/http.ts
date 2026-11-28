/**
 * Streamable HTTP transport (2026-07-28) for the interpreter: one POST per
 * request, JSON response, no sessions, no GET stream.
 *
 * Framework-neutral: give it the method, headers and raw body; it returns the
 * status, headers and body to send. Used by the hosted function and the local runner.
 */
import { decodeHeaderValue, getHeader, type HeaderSource } from "./headers.js";
import { ErrorCode, isRecord, META, NAMED_METHODS, type JsonRpcResponse } from "./protocol.js";
import type { McpServer } from "./server.js";

export interface HttpRequestLike {
  method: string;
  headers: HeaderSource;
  body: string;
}

export interface HttpResponseLike {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface HttpOptions {
  /**
   * Origin policy (DNS-rebinding protection). When a request carries an
   * `Origin` header and this returns false, the server answers 403.
   * Defaults to allowing every origin, which suits a public hosted endpoint.
   */
  allowOrigin?: (origin: string) => boolean;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export async function handleHttpRequest(
  server: McpServer,
  request: HttpRequestLike,
  options: HttpOptions = {},
): Promise<HttpResponseLike> {
  const origin = getHeader(request.headers, "origin");
  if (origin && options.allowOrigin && !options.allowOrigin(origin)) {
    return rpcError(403, undefined, ErrorCode.InvalidRequest, `Origin ${origin} is not allowed`);
  }

  if (request.method.toUpperCase() !== "POST") {
    // 2026-07-28 removed the GET stream and DELETE session termination.
    return { status: 405, headers: { Allow: "POST" }, body: "" };
  }

  let message: unknown;
  try {
    message = JSON.parse(request.body);
  } catch {
    return rpcError(400, undefined, ErrorCode.ParseError, "Body is not valid JSON");
  }
  if (!isRecord(message)) {
    return rpcError(400, undefined, ErrorCode.InvalidRequest, "Body must be a single JSON-RPC object (no batches)");
  }

  const id = typeof message.id === "string" || typeof message.id === "number" ? message.id : undefined;
  const isNotification = !("id" in message);

  if (isNotification) {
    const response = await server.handle(message);
    return response ? { status: 400, headers: JSON_HEADERS, body: JSON.stringify(response) } : { status: 202, headers: {}, body: "" };
  }

  const mismatch = validateHeaders(request.headers, message);
  if (mismatch) return rpcError(400, id, ErrorCode.HeaderMismatch, `Header mismatch: ${mismatch}`);

  const response = (await server.handle(message)) as JsonRpcResponse;
  return { status: statusFor(response), headers: JSON_HEADERS, body: JSON.stringify(response) };
}

/**
 * Checks `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` against the body.
 * Returns a description of the first problem, or null when they agree.
 */
export function validateHeaders(headers: HeaderSource, message: Record<string, unknown>): string | null {
  const method = typeof message.method === "string" ? message.method : "";
  const params = isRecord(message.params) ? message.params : {};
  const meta = isRecord(params._meta) ? params._meta : {};

  const versionHeader = getHeader(headers, "mcp-protocol-version");
  if (versionHeader === undefined) return "MCP-Protocol-Version header is required";
  const bodyVersion = meta[META.protocolVersion];
  if (typeof bodyVersion === "string" && versionHeader !== bodyVersion) {
    return `MCP-Protocol-Version header '${versionHeader}' does not match body value '${bodyVersion}'`;
  }

  const methodHeader = getHeader(headers, "mcp-method");
  if (methodHeader === undefined) return "Mcp-Method header is required";
  if (methodHeader !== method) return `Mcp-Method header '${methodHeader}' does not match body value '${method}'`;

  const nameField = NAMED_METHODS[method];
  if (nameField) {
    const rawName = getHeader(headers, "mcp-name");
    if (rawName === undefined) return `Mcp-Name header is required for ${method}`;
    const name = decodeHeaderValue(rawName);
    if (name === null) return "Mcp-Name header contains invalid characters";
    const bodyName = params[nameField];
    if (name !== bodyName) return `Mcp-Name header value '${name}' does not match body value '${String(bodyName)}'`;
  }
  return null;
}

function statusFor(response: JsonRpcResponse): number {
  if (!("error" in response)) return 200;
  switch (response.error.code) {
    case ErrorCode.MethodNotFound:
      return 404;
    case ErrorCode.InternalError:
      return 500;
    case ErrorCode.ParseError:
    case ErrorCode.InvalidRequest:
    case ErrorCode.InvalidParams:
    case ErrorCode.HeaderMismatch:
    case ErrorCode.MissingRequiredClientCapability:
    case ErrorCode.UnsupportedProtocolVersion:
      return 400;
    default:
      return 200;
  }
}

function rpcError(status: number, id: string | number | undefined, code: number, message: string): HttpResponseLike {
  const body = id === undefined ? { jsonrpc: "2.0", error: { code, message } } : { jsonrpc: "2.0", id, error: { code, message } };
  return { status, headers: JSON_HEADERS, body: JSON.stringify(body) };
}
