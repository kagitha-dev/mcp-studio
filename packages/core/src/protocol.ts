/**
 * Constants and wire types for MCP protocol revision 2026-07-28.
 *
 * Spec: https://modelcontextprotocol.io/specification/2026-07-28
 */

export const PROTOCOL_VERSION = "2026-07-28" as const;
export const SUPPORTED_VERSIONS: readonly string[] = [PROTOCOL_VERSION];

/** Reserved `_meta` keys used on every request / result. */
export const META = {
  protocolVersion: "io.modelcontextprotocol/protocolVersion",
  clientInfo: "io.modelcontextprotocol/clientInfo",
  clientCapabilities: "io.modelcontextprotocol/clientCapabilities",
  logLevel: "io.modelcontextprotocol/logLevel",
  serverInfo: "io.modelcontextprotocol/serverInfo",
} as const;

/** JSON-RPC and MCP error codes. */
export const ErrorCode = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  /** Headers missing, malformed, or not matching the body (Streamable HTTP). */
  HeaderMismatch: -32020,
  MissingRequiredClientCapability: -32021,
  UnsupportedProtocolVersion: -32022,
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Methods the interpreter implements. */
export const Method = {
  Discover: "server/discover",
  ToolsList: "tools/list",
  ToolsCall: "tools/call",
  ResourcesList: "resources/list",
  ResourcesRead: "resources/read",
  ResourceTemplatesList: "resources/templates/list",
  PromptsList: "prompts/list",
  PromptsGet: "prompts/get",
} as const;

/** Methods whose Streamable HTTP POST must carry an `Mcp-Name` header. */
export const NAMED_METHODS: Record<string, "name" | "uri"> = {
  [Method.ToolsCall]: "name",
  [Method.PromptsGet]: "name",
  [Method.ResourcesRead]: "uri",
};

export type JsonRpcId = string | number;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcErrorResponse {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  error: JsonRpcError;
}

export type ResultType = "complete" | "input_required";
export type CacheScope = "public" | "private";

export interface Result {
  resultType: ResultType;
  _meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface JsonRpcResultResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: Result;
}

export type JsonRpcResponse = JsonRpcResultResponse | JsonRpcErrorResponse;

export interface Implementation {
  name: string;
  version: string;
  title?: string;
}

export interface RequestMeta {
  protocolVersion: string;
  clientCapabilities: Record<string, unknown>;
  clientInfo?: Implementation;
  raw: Record<string, unknown>;
}

/** Content block types the interpreter emits. */
export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "resource"; resource: { uri: string; mimeType?: string; text: string } };

export interface CallToolResult extends Result {
  content: ContentBlock[];
  structuredContent?: unknown;
  isError?: boolean;
}

/** Error thrown inside the interpreter that maps to a JSON-RPC error response. */
export class McpError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = "McpError";
  }

  toJson(): JsonRpcError {
    return this.data === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, data: this.data };
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
