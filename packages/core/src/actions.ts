/**
 * Action executors. Each turns validated tool arguments into a tool result.
 *
 * Side effects (network, database, files, scripts) go through adapters the
 * host supplies, so the same interpreter runs in a browser Web Worker, in the
 * hosted Vercel function (templates + allowlisted HTTP only) and locally.
 */
import type { Action } from "./project.js";
import { lookup, renderString, renderValue } from "./template.js";

export interface SqlAdapter {
  /**
   * Runs one statement. When `readOnly` is true the adapter must guarantee no
   * change persists (open read-only, or roll back), on top of the
   * interpreter's own check.
   */
  query(
    sql: string,
    params: unknown[],
    options?: { readOnly: boolean },
  ): Promise<{ rows: Record<string, unknown>[]; columns?: string[]; changes?: number }>;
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
  /**
   * Secrets the learner keeps in their own runtime (e.g. a GitHub token).
   * Available as `{{secrets.NAME}}` in HTTP headers only, so they never end
   * up in a URL, a body or anything the model reads.
   */
  secrets?: Record<string, string>;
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

  const timeoutMs = adapters.httpTimeoutMs ?? 10_000;
  const maxBytes = adapters.maxResponseBytes ?? 1_000_000;

  // An optional first request, e.g. "where is this city?", whose answer the main request uses.
  if (action.lookup) {
    const lookupUrl = allowedUrl(action.lookup.url, context, adapters);
    const found = await fetchParsed(doFetch, lookupUrl, { method: "GET" }, timeoutMs, maxBytes);
    if (!found.response.ok) {
      return { text: `${lookupUrl.host} answered ${found.response.status} ${found.response.statusText}`.trim(), isError: true };
    }
    const value = action.lookup.path ? lookup(found.parsed, action.lookup.path) : found.parsed;
    if (value === undefined || value === null) {
      return { text: renderString(action.lookup.notFound ?? "Nothing was found.", context) };
    }
    context = { ...context, lookup: value };
  }

  const url = allowedUrl(action.url, context, adapters);

  const headers: Record<string, string> = {};
  const secrets = adapters.secrets ?? {};
  for (const [key, value] of Object.entries(action.headers ?? {})) {
    for (const needed of secretNames(value)) {
      if (!secrets[needed]) {
        throw new ToolError(`This tool needs the secret ${needed}, which is not set in this runtime.`);
      }
    }
    headers[key] = renderString(value, { ...context, secrets });
  }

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

  const { response, raw, parsed } = await fetchParsed(doFetch, url, { method: action.method, headers, body }, timeoutMs, maxBytes);

  if (!response.ok) {
    const message = (parsed as { message?: unknown })?.message;
    const detail = typeof message === "string" ? message : truncate(raw, 300);
    return { text: `${url.host} answered ${response.status} ${response.statusText}: ${detail}`.trim(), isError: true };
  }

  const shaped = action.shape ? shapeValue(parsed, action.shape) : parsed;
  const responseContext: Record<string, unknown> = { ...context, response: shaped, status: response.status };
  // A list reply can be written one line per item, so the model reads sentences and not raw JSON.
  let lines: string | undefined;
  if (action.each !== undefined && Array.isArray(shaped)) {
    if (shaped.length === 0 && action.empty !== undefined) return { text: renderString(action.empty, responseContext) };
    lines = shaped.map((item) => renderString(action.each!, { ...responseContext, item })).join("\n");
    responseContext.list = lines;
    responseContext.count = shaped.length;
  }
  return {
    text: action.text !== undefined ? renderString(action.text, responseContext) : lines !== undefined ? lines : typeof shaped === "string" ? shaped : JSON.stringify(shaped, null, 2),
    structured: action.structured === undefined ? undefined : renderValue(action.structured, responseContext),
  };
}

/** Renders a URL template and checks it against the runtime's rules. */
function allowedUrl(template: string, context: Record<string, unknown>, adapters: Adapters): URL {
  let url: URL;
  try {
    url = new URL(renderString(template, context));
  } catch {
    throw new ToolError(`The URL template did not produce a valid URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ToolError(`Only http and https URLs are allowed.`);
  }
  const allowed = adapters.allowUrl ? adapters.allowUrl(url) : true;
  if (!allowed) throw new ToolError(`Calls to ${url.host} are not allowed in this runtime.`);
  return url;
}

/** One request with a timeout and a size cap. The body is parsed as JSON when it is JSON. */
async function fetchParsed(
  doFetch: typeof fetch,
  url: URL,
  init: { method: string; headers?: Record<string, string>; body?: string },
  timeoutMs: number,
  maxBytes: number,
): Promise<{ response: Response; raw: string; parsed: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let raw: string;
  try {
    response = await doFetch(url.toString(), { ...init, signal: controller.signal, redirect: "error" });
    raw = await readLimited(response, maxBytes);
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
  return { response, raw, parsed };
}

const SECRET_TOKEN = /\{\{\s*secrets\.([A-Za-z_][A-Za-z0-9_]*)/g;

/** Names of secrets a template references, e.g. `Bearer {{secrets.GITHUB_TOKEN}}`. */
export function secretNames(template: unknown): string[] {
  if (typeof template !== "string") return [];
  return [...template.matchAll(SECRET_TOKEN)].map((m) => m[1] ?? "");
}

/** Applies an HTTP action's `shape`: pick a path, keep some fields, cap the length. */
export function shapeValue(value: unknown, shape: { path?: string; fields?: string[]; limit?: number }): unknown {
  let current = shape.path ? lookup(value, shape.path) : value;
  const pickFields = (item: unknown) => {
    if (!shape.fields || !item || typeof item !== "object") return item;
    const out: Record<string, unknown> = {};
    for (const field of shape.fields) {
      const key = field.split(".").at(-1) ?? field;
      out[out[key] === undefined ? key : field] = lookup(item, field) ?? null;
    }
    return out;
  };
  if (Array.isArray(current)) {
    if (shape.limit) current = current.slice(0, shape.limit);
    return (current as unknown[]).map(pickFields);
  }
  return pickFields(current);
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
  const query = action.queryFrom !== undefined ? String(args[action.queryFrom] ?? "") : action.query;
  if (!query.trim()) throw new ToolError("There is no SQL query to run.");
  if (!action.allowWrites && !isReadOnlySql(query)) {
    throw new ToolError("This tool is read-only: only a single SELECT statement is allowed.");
  }
  const params = action.params.map((name) => args[name] ?? null);
  let outcome: Awaited<ReturnType<SqlAdapter["query"]>>;
  try {
    outcome = await adapters.sql.query(query, params, { readOnly: !action.allowWrites });
  } catch (error) {
    throw new ToolError(`The database rejected the query: ${(error as Error).message}`);
  }
  const { rows, changes } = outcome;
  const text =
    rows.length > 0 ? JSON.stringify(rows, null, 2) : changes ? `${changes} row${changes === 1 ? "" : "s"} changed.` : "No rows.";
  return { text, structured: { rows } };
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
