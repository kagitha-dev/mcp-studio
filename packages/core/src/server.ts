/**
 * The interpreter: a stateless MCP server (revision 2026-07-28) built from a
 * project file. Every request is handled on its own; nothing is remembered
 * between calls, which is what lets one hosted function serve any project.
 */
import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import { runAction, ToolError, type Adapters } from "./actions.js";
import {
  buildPromptDefinition,
  buildResourceDefinition,
  buildToolDefinition,
  type ToolDefinition,
} from "./definitions.js";
import { loadProject, type ErrorCase, type Project, type Tool } from "./project.js";
import {
  ErrorCode,
  isRecord,
  McpError,
  META,
  Method,
  PROTOCOL_VERSION,
  SUPPORTED_VERSIONS,
  type CallToolResult,
  type ContentBlock,
  type Implementation,
  type JsonRpcId,
  type JsonRpcResponse,
  type RequestMeta,
  type Result,
} from "./protocol.js";
import { renderString, TemplateError } from "./template.js";

export interface ServerOptions {
  adapters?: Adapters;
  /** Override the identity reported in `_meta` (defaults to the project's server name/version). */
  serverInfo?: Implementation;
  /** Include `io.modelcontextprotocol/serverInfo` in every result's `_meta`. Default true. */
  includeServerInfo?: boolean;
}

export interface McpServer {
  readonly project: Project;
  readonly serverInfo: Implementation;
  /** The tool definitions exactly as `tools/list` returns them. */
  toolDefinitions(): ToolDefinition[];
  /**
   * Handles one JSON-RPC message. Returns the response, or `null` for a
   * notification (which gets no response).
   */
  handle(message: unknown): Promise<JsonRpcResponse | null>;
}

type Handler = (params: Record<string, unknown>, meta: RequestMeta) => Promise<Result> | Result;

export function createServer(projectInput: unknown, options: ServerOptions = {}): McpServer {
  const project = loadProject(projectInput);
  const adapters = options.adapters ?? {};
  const serverInfo: Implementation = options.serverInfo ?? {
    name: project.server.name,
    version: project.server.version,
    ...(project.server.title ? { title: project.server.title } : {}),
  };
  const includeServerInfo = options.includeServerInfo ?? true;

  const ajv = new Ajv2020({ allErrors: true, useDefaults: true, strict: false });
  const tools = new Map<string, { tool: Tool; definition: ToolDefinition; validate: ValidateFunction; validateOutput?: ValidateFunction }>();
  for (const tool of project.tools) {
    const definition = buildToolDefinition(tool);
    tools.set(tool.name, {
      tool,
      definition,
      validate: ajv.compile(definition.inputSchema),
      validateOutput: definition.outputSchema ? ajv.compile(definition.outputSchema) : undefined,
    });
  }

  const cache = { ttlMs: project.cache.ttlMs, cacheScope: project.cache.scope };

  const capabilities: Record<string, unknown> = {};
  if (project.tools.length > 0) capabilities.tools = {};
  if (project.resources.length > 0) capabilities.resources = {};
  if (project.prompts.length > 0) capabilities.prompts = {};

  const complete = (body: Record<string, unknown>): Result => ({
    resultType: "complete",
    ...body,
    ...(includeServerInfo ? { _meta: { [META.serverInfo]: serverInfo } } : {}),
  });

  const handlers: Record<string, Handler> = {
    [Method.Discover]: () =>
      complete({
        supportedVersions: [...SUPPORTED_VERSIONS],
        capabilities,
        ...(project.server.instructions ? { instructions: project.server.instructions } : {}),
        ...cache,
      }),

    [Method.ToolsList]: () => {
      requireCapability("tools");
      return complete({ tools: [...tools.values()].map((t) => t.definition), ...cache });
    },

    [Method.ToolsCall]: async (params) => {
      requireCapability("tools");
      const name = params.name;
      if (typeof name !== "string") throw new McpError(ErrorCode.InvalidParams, "tools/call needs a string `name`");
      const entry = tools.get(name);
      if (!entry) throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`, { name });
      const rawArgs = params.arguments ?? {};
      if (!isRecord(rawArgs)) throw new McpError(ErrorCode.InvalidParams, "`arguments` must be an object");
      return complete(await callTool(entry, structuredClone(rawArgs)));
    },

    [Method.ResourcesList]: () => {
      requireCapability("resources");
      return complete({ resources: project.resources.map(buildResourceDefinition), ...cache });
    },

    [Method.ResourceTemplatesList]: () => {
      requireCapability("resources");
      return complete({ resourceTemplates: [], ...cache });
    },

    [Method.ResourcesRead]: (params) => {
      requireCapability("resources");
      const uri = params.uri;
      if (typeof uri !== "string") throw new McpError(ErrorCode.InvalidParams, "resources/read needs a string `uri`");
      const resource = project.resources.find((r) => r.uri === uri);
      // 2026-07-28: resource not found is Invalid Params (-32602), no longer -32002.
      if (!resource) throw new McpError(ErrorCode.InvalidParams, `Resource not found: ${uri}`, { uri });
      return complete({ contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: resource.text }], ...cache });
    },

    [Method.PromptsList]: () => {
      requireCapability("prompts");
      return complete({ prompts: project.prompts.map(buildPromptDefinition), ...cache });
    },

    [Method.PromptsGet]: (params) => {
      requireCapability("prompts");
      const name = params.name;
      if (typeof name !== "string") throw new McpError(ErrorCode.InvalidParams, "prompts/get needs a string `name`");
      const prompt = project.prompts.find((p) => p.name === name);
      if (!prompt) throw new McpError(ErrorCode.InvalidParams, `Unknown prompt: ${name}`, { name });
      const args = params.arguments ?? {};
      if (!isRecord(args)) throw new McpError(ErrorCode.InvalidParams, "`arguments` must be an object");
      const missing = prompt.arguments.filter((a) => a.required && (args[a.name] === undefined || args[a.name] === ""));
      if (missing.length > 0) {
        throw new McpError(ErrorCode.InvalidParams, `Missing required argument(s): ${missing.map((a) => a.name).join(", ")}`);
      }
      return complete({
        ...(prompt.description ? { description: prompt.description } : {}),
        messages: prompt.messages.map((m) => ({ role: m.role, content: { type: "text", text: renderString(m.text, args) } })),
      });
    },
  };

  function requireCapability(name: string) {
    if (!(name in capabilities)) {
      throw new McpError(ErrorCode.MethodNotFound, `This server has no ${name}`);
    }
  }

  async function callTool(
    entry: { tool: Tool; validate: ValidateFunction; validateOutput?: ValidateFunction },
    args: Record<string, unknown>,
  ): Promise<Omit<CallToolResult, "resultType">> {
    // Input validation failures are tool execution errors, so the model can correct itself.
    if (!entry.validate(args)) {
      const problems = (entry.validate.errors ?? []).map((e) => {
        const where = e.instancePath ? e.instancePath.slice(1) : "arguments";
        if (e.keyword === "required") return `missing required input "${(e.params as { missingProperty: string }).missingProperty}"`;
        if (e.keyword === "additionalProperties") return `unknown input "${(e.params as { additionalProperty: string }).additionalProperty}"`;
        return `${where} ${e.message}`;
      });
      return toolError(`Invalid input: ${problems.join("; ")}.`);
    }

    const failed = entry.tool.errorCases.find((c) => errorCaseMatches(c, args));
    if (failed) return toolError(renderString(failed.message, args));

    try {
      const outcome = await runAction(entry.tool.action, args, adapters);
      if (outcome.isError) return toolError(outcome.text);
      const content: ContentBlock[] = [{ type: "text", text: outcome.text }];
      if (entry.validateOutput) {
        if (outcome.structured === undefined) {
          return toolError("The tool declares an output schema but produced no structured output.");
        }
        if (!entry.validateOutput(outcome.structured)) {
          const why = (entry.validateOutput.errors ?? []).map((e) => `${e.instancePath || "output"} ${e.message}`).join("; ");
          return toolError(`Structured output does not match the output schema: ${why}.`);
        }
      }
      return outcome.structured === undefined ? { content } : { content, structuredContent: outcome.structured };
    } catch (error) {
      if (error instanceof ToolError || error instanceof TemplateError) return toolError(error.message);
      return toolError(`The tool failed: ${(error as Error)?.message ?? String(error)}`);
    }
  }

  async function handle(message: unknown): Promise<JsonRpcResponse | null> {
    if (!isRecord(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
      const id = isRecord(message) ? validId(message.id) : undefined;
      return errorResponse(id, new McpError(ErrorCode.InvalidRequest, "Not a valid JSON-RPC 2.0 request"));
    }
    if (!("id" in message)) {
      // A notification: no response. The core protocol defines none client-to-server over HTTP.
      return null;
    }
    const id = validId(message.id);
    if (id === undefined) {
      return errorResponse(undefined, new McpError(ErrorCode.InvalidRequest, "Request id must be a string or number"));
    }
    const params = message.params ?? {};
    try {
      if (!isRecord(params)) throw new McpError(ErrorCode.InvalidParams, "`params` must be an object");
      const handler = handlers[message.method];
      if (!handler) {
        const hint = message.method === "initialize" ? " (2026-07-28 has no initialize handshake; send _meta on every request)" : "";
        throw new McpError(ErrorCode.MethodNotFound, `Method not found: ${message.method}${hint}`, {
          supported: [...SUPPORTED_VERSIONS],
        });
      }
      const meta = readMeta(params);
      const result = await handler(params, meta);
      return { jsonrpc: "2.0", id, result };
    } catch (error) {
      if (error instanceof McpError) return errorResponse(id, error);
      return errorResponse(id, new McpError(ErrorCode.InternalError, "Internal error"));
    }
  }

  return {
    project,
    serverInfo,
    toolDefinitions: () => [...tools.values()].map((t) => t.definition),
    handle,
  };
}

/** Reads and validates the per-request protocol fields in `params._meta`. */
export function readMeta(params: Record<string, unknown>): RequestMeta {
  const meta = params._meta;
  if (!isRecord(meta)) {
    throw new McpError(ErrorCode.InvalidParams, `Missing params._meta with ${META.protocolVersion} and ${META.clientCapabilities}`);
  }
  const version = meta[META.protocolVersion];
  if (typeof version !== "string") {
    throw new McpError(ErrorCode.InvalidParams, `Missing ${META.protocolVersion} in params._meta`);
  }
  if (!SUPPORTED_VERSIONS.includes(version)) {
    throw new McpError(ErrorCode.UnsupportedProtocolVersion, "Unsupported protocol version", {
      supported: [...SUPPORTED_VERSIONS],
      requested: version,
    });
  }
  const capabilities = meta[META.clientCapabilities];
  if (!isRecord(capabilities)) {
    throw new McpError(ErrorCode.InvalidParams, `Missing ${META.clientCapabilities} in params._meta`);
  }
  const clientInfo = meta[META.clientInfo];
  return {
    protocolVersion: version,
    clientCapabilities: capabilities,
    clientInfo: isRecord(clientInfo) ? (clientInfo as unknown as Implementation) : undefined,
    raw: meta,
  };
}

function errorCaseMatches(errorCase: ErrorCase, args: Record<string, unknown>): boolean {
  const value = args[errorCase.when.input];
  switch (errorCase.when.op) {
    case "missing":
      return value === undefined || value === null || value === "";
    case "equals":
      return value !== undefined && String(value) === (errorCase.when.value ?? "");
    case "matches":
      try {
        return value !== undefined && new RegExp(errorCase.when.value ?? "").test(String(value));
      } catch {
        return false;
      }
  }
}

function toolError(text: string): Omit<CallToolResult, "resultType"> {
  return { content: [{ type: "text", text }], isError: true };
}

function validId(id: unknown): JsonRpcId | undefined {
  return typeof id === "string" || (typeof id === "number" && Number.isFinite(id)) ? id : undefined;
}

function errorResponse(id: JsonRpcId | undefined, error: McpError): JsonRpcResponse {
  return id === undefined ? { jsonrpc: "2.0", error: error.toJson() } : { jsonrpc: "2.0", id, error: error.toJson() };
}

export { PROTOCOL_VERSION };
