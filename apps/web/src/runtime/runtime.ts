/**
 * The studio's MCP client. Every action in the studio goes through here as a
 * real Streamable HTTP exchange, and each one is recorded in the wire log that
 * the stage, coach and inspector read.
 */
import { buildHeaders, buildRequest, type HttpRequestLike, type HttpResponseLike, type RequestOptions } from "@mcp-studio/core";
import { createStore } from "../lib/store";
import type { WorkerConfig, WorkerRequest, WorkerResponse } from "./protocol";

export type Origin = "host" | "studio" | "tester" | "inspector";
export type ExchangeKind = "ok" | "tool-error" | "protocol-error" | "transport-error";

export interface Exchange {
  seq: number;
  at: number;
  durationMs: number;
  /** Which server answered: the learner's project or a demo. */
  server: string;
  origin: Origin;
  method: string;
  request: { headers: Record<string, string>; body: unknown; raw: string };
  response: { status: number; headers: Record<string, string>; body: unknown };
  kind: ExchangeKind;
}

export interface Transport {
  load(project: unknown): Promise<void>;
  configure?(config: WorkerConfig): Promise<void>;
  send(request: HttpRequestLike & { headers: Record<string, string> }): Promise<HttpResponseLike>;
  dispose?(): void;
}

/** Transport that talks to the interpreter in a Web Worker. */
export function workerTransport(): Transport {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  let nextId = 1;
  const pending = new Map<number, (message: WorkerResponse) => void>();
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    pending.get(event.data.id)?.(event.data);
    pending.delete(event.data.id);
  };
  const call = (message: Omit<WorkerRequest, "id"> & { type: WorkerRequest["type"] }) =>
    new Promise<WorkerResponse>((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      worker.postMessage({ ...message, id } as WorkerRequest);
    });
  return {
    async load(project) {
      const reply = await call({ type: "load", project } as never);
      if (reply.type === "error") throw new Error(reply.error);
    },
    async configure(config) {
      const reply = await call({ type: "configure", config } as never);
      if (reply.type === "error") throw new Error(reply.error);
    },
    async send(request) {
      const reply = await call({ type: "http", request } as never);
      if (reply.type === "error") throw new Error(reply.error);
      if (reply.type !== "http") throw new Error("Unexpected worker reply");
      return reply.response;
    },
    dispose: () => worker.terminate(),
  };
}

export const MAX_EXCHANGES = 200;
export const wireLog = createStore<Exchange[]>([]);
let seq = 0;

export function classify(status: number, body: unknown): ExchangeKind {
  if (body && typeof body === "object") {
    if ("error" in body) return "protocol-error";
    const result = (body as { result?: { isError?: boolean } }).result;
    if (result?.isError) return "tool-error";
    if (status >= 200 && status < 300) return "ok";
  }
  if (status === 202) return "ok";
  return status >= 400 ? "protocol-error" : "ok";
}

export class Runtime {
  private ready: Promise<void> = Promise.resolve();

  constructor(
    public label: string,
    private readonly transport: Transport,
  ) {}

  /** Loads (or reloads) a project into the server. Later sends wait for it. */
  load(project: unknown, label?: string): Promise<void> {
    if (label) this.label = label;
    this.ready = this.ready.catch(() => undefined).then(() => this.transport.load(project));
    return this.ready;
  }

  /** Changes runtime-only settings (secrets, folder, database) without touching the project. */
  configure(config: WorkerConfig): Promise<void> {
    this.ready = this.ready.catch(() => undefined).then(() => this.transport.configure?.(config));
    return this.ready;
  }

  /** Sends a well-formed 2026-07-28 request. */
  async send(method: string, params: Record<string, unknown> = {}, origin: Origin = "studio", options: RequestOptions = {}) {
    const request = buildRequest(method, params, options);
    return this.sendRaw(buildHeaders(request), JSON.stringify(request), origin);
  }

  /** Sends anything at all: used by break-it rounds to show the server's defences. */
  async sendRaw(headers: Record<string, string>, raw: string, origin: Origin = "inspector"): Promise<Exchange> {
    await this.ready.catch(() => undefined);
    const started = performance.now();
    let response: HttpResponseLike;
    try {
      response = await this.transport.send({ method: "POST", headers, body: raw });
    } catch (error) {
      response = { status: 0, headers: {}, body: JSON.stringify({ transportError: (error as Error).message }) };
    }
    const body = parse(response.body);
    let requestBody: unknown = raw;
    try {
      requestBody = JSON.parse(raw);
    } catch {
      /* deliberately malformed */
    }
    const exchange: Exchange = {
      seq: ++seq,
      at: Date.now(),
      durationMs: Math.round(performance.now() - started),
      server: this.label,
      origin,
      method: typeof (requestBody as { method?: unknown })?.method === "string" ? (requestBody as { method: string }).method : "(invalid)",
      request: { headers, body: requestBody, raw },
      response: { status: response.status, headers: response.headers, body },
      kind: response.status === 0 ? "transport-error" : classify(response.status, body),
    };
    wireLog.set((log) => [...log, exchange].slice(-MAX_EXCHANGES));
    return exchange;
  }
}

function parse(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Convenience accessors for a JSON-RPC response body. */
export function resultOf(exchange: Exchange | null | undefined): Record<string, any> | undefined {
  const body = exchange?.response?.body as { result?: Record<string, any> } | null | undefined;
  return body && typeof body === "object" ? body.result : undefined;
}

export function errorOf(exchange: Exchange | null | undefined): { code: number; message: string; data?: unknown } | undefined {
  const body = exchange?.response?.body as { error?: { code: number; message: string; data?: unknown } } | null | undefined;
  return body && typeof body === "object" ? body.error : undefined;
}
