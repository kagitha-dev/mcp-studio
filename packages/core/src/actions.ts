/**
 * Action executors. Each turns validated tool arguments into a tool result.
 *
 * Side effects (network, database, files, scripts) go through adapters the
 * host supplies, so the same interpreter runs in a browser Web Worker, in the
 * hosted Vercel function (templates + allowlisted HTTP only) and locally.
 */
import type { Action } from "./project.js";
import { renderString, renderValue } from "./template.js";

export interface SqlAdapter {
  query(sql: string, params: unknown[]): Promise<{ rows: Record<string, unknown>[]; columns?: string[] }>;
}

export interface FileEntry {
  name: string;
  type: "file" | "directory";
  size?: number;
}

export interface FileAdapter {
  read(path: string): Promise<string>;
  list(path: string): Promise<FileEntry[]>;
  search(path: string, query: string): Promise<{ path: string; line: number; text: string }[]>;
}

export interface ScriptAdapter {
  run(code: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface Adapters {
  /** Defaults to the global `fetch` when present. */
  fetch?: typeof fetch;
  /** Policy for outbound HTTP. Return false to block a URL. Defaults to allowing http(s). */
  allowUrl?: (url: URL) => boolean;
  sql?: SqlAdapter;
  files?: FileAdapter;
  script?: ScriptAdapter;
  /** Per-call timeout for HTTP actions in milliseconds. Default 10 s. */
  httpTimeoutMs?: number;
  /** Maximum HTTP response body size in bytes. Default 1 MB. */
  maxResponseBytes?: number;
}

export interface ActionOutcome {
  text: string;
  structured?: unknown;
  isError?: boolean;
}

/** An error the tool reports back to the model (`isError: true`), not a protocol error. */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

export async function runAction(
  action: Action,
  args: Record<string, unknown>,
  adapters: Adapters,
): Promise<ActionOutcome> {
  const context = { ...args, input: args };
  switch (action.type) {
    case "template":
      return {
        text: renderString(action.text, context),
        structured: action.structured === undefined ? undefined : renderValue(action.structured, context),
      };
    case "http":
      return runHttp(action, context, adapters);
    case "sql":
      return runSql(action, args, adapters);
    case "file":
      return runFile(action, context, adapters);
    case "script":
      return runScript(action, args, adapters);
  }
}

async function runHttp(
  action: Extract<Action, { type: "http" }>,
  context: Record<string, unknown>,
  adapters: Adapters,
): Promise<ActionOutcome> {
  const doFetch = adapters.fetch ?? (typeof fetch === "function" ? fetch : undefined);
  if (!doFetch) throw new ToolError("HTTP calls are not available in this runtime.");

  let url: URL;
  try {
    url = new URL(renderString(action.url, context));
  } catch {
    throw new ToolError(`The URL template did not produce a valid URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ToolError(`Only http and https URLs are allowed.`);
  }
  const allowed = adapters.allowUrl ? adapters.allowUrl(url) : true;
  if (!allowed) throw new ToolError(`Calls to ${url.host} are not allowed in this runtime.`);

  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(action.headers ?? {})) headers[key] = renderString(value, context);

  let body: string | undefined;
  if (action.method !== "GET" && action.body !== undefined) {
    const rendered = renderValue(action.body, context);
    if (typeof rendered === "string") body = rendered;
    else {
      body = JSON.stringify(rendered);
      if (!Object.keys(headers).some((h) => h.toLowerCase() === "content-type")) {
        headers["Content-Type"] = "application/json";
      }
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), adapters.httpTimeoutMs ?? 10_000);
  let response: Response;
  let raw: string;
  try {
    response = await doFetch(url.toString(), {
      method: action.method,
      headers,
      body,
      signal: controller.signal,
      redirect: "error",
    });
    raw = await readLimited(response, adapters.maxResponseBytes ?? 1_000_000);
  } catch (error) {
    if (error instanceof ToolError) throw error;
    const reason = controller.signal.aborted ? "timed out" : (error as Error).message;
    throw new ToolError(`The request to ${url.host} failed: ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    /* not JSON: keep text */
  }

  if (!response.ok) {
    return { text: `${url.host} answered ${response.status} ${response.statusText}: ${truncate(raw, 500)}`, isError: true };
  }

  const responseContext = { ...context, response: parsed, status: response.status };
  return {
    text: action.text !== undefined ? renderString(action.text, responseContext) : typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2),
    structured: action.structured === undefined ? undefined : renderValue(action.structured, responseContext),
  };
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
  const text = await response.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new ToolError(`The response was larger than ${Math.round(maxBytes / 1000)} KB.`);
  }
  return text;
}

const READ_ONLY_SQL = /^\s*(select|with|explain|pragma\s+table_info)\b/i;

/** Rejects anything but a single read statement. The adapter should also open the database read-only. */
export function isReadOnlySql(sql: string): boolean {
  const withoutTrailing = sql.trim().replace(/;\s*$/, "");
  if (withoutTrailing.includes(";")) return false;
  if (!READ_ONLY_SQL.test(withoutTrailing)) return false;
  return !/\b(insert|update|delete|drop|alter|create|replace|attach|detach|vacuum)\b/i.test(withoutTrailing);
}

async function runSql(
  action: Extract<Action, { type: "sql" }>,
  args: Record<string, unknown>,
  adapters: Adapters,
): Promise<ActionOutcome> {
  if (!adapters.sql) throw new ToolError("SQL queries are not available in this runtime.");
  if (!action.allowWrites && !isReadOnlySql(action.query)) {
    throw new ToolError("This tool is read-only: only a single SELECT statement is allowed.");
  }
  const params = action.params.map((name) => args[name] ?? null);
  const { rows } = await adapters.sql.query(action.query, params);
  return {
    text: rows.length === 0 ? "No rows." : JSON.stringify(rows, null, 2),
    structured: { rows },
  };
}

/** Normalises a relative path and rejects anything that escapes the granted folder. */
export function safeRelativePath(path: string): string {
  const trimmed = path.trim().replace(/\\/g, "/");
  if (trimmed.startsWith("/") || /^[A-Za-z]:/.test(trimmed)) {
    throw new ToolError("Paths must be relative to the shared folder.");
  }
  const parts: string[] = [];
  for (const part of trimmed.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") throw new ToolError("Paths may not leave the shared folder ('..' is not allowed).");
    parts.push(part);
  }
  return parts.join("/");
}

async function runFile(
  action: Extract<Action, { type: "file" }>,
  context: Record<string, unknown>,
  adapters: Adapters,
): Promise<ActionOutcome> {
  if (!adapters.files) throw new ToolError("File access is not available in this runtime.");
  const path = safeRelativePath(renderString(action.path, context));
  switch (action.operation) {
    case "read": {
      const text = await adapters.files.read(path);
      return { text };
    }
    case "list": {
      const entries = await adapters.files.list(path);
      return {
        text: entries.length === 0 ? "The folder is empty." : entries.map((e) => (e.type === "directory" ? `${e.name}/` : e.name)).join("\n"),
        structured: { entries },
      };
    }
    case "search": {
      const query = renderString(action.query ?? "", context);
      if (!query) throw new ToolError("A search needs some text to look for.");
      const matches = await adapters.files.search(path, query);
      return {
        text: matches.length === 0 ? "No matches." : matches.map((m) => `${m.path}:${m.line}: ${m.text}`).join("\n"),
        structured: { matches },
      };
    }
  }
}

async function runScript(
  action: Extract<Action, { type: "script" }>,
  args: Record<string, unknown>,
  adapters: Adapters,
): Promise<ActionOutcome> {
  if (!adapters.script) throw new ToolError("JavaScript actions are not available in this runtime.");
  const value = await adapters.script.run(action.code, args);
  if (typeof value === "string") return { text: value };
  return { text: JSON.stringify(value, null, 2), structured: value };
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
