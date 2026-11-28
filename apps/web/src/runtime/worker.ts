/// <reference lib="webworker" />
/**
 * The learner's MCP server, running in a Web Worker.
 *
 * It receives raw Streamable HTTP requests (method, headers, body) and answers
 * them with the Phase 1 interpreter, exactly as the hosted endpoint will.
 */
import { createServer, handleHttpRequest, type Adapters, type McpServer } from "@mcp-studio/core";
import { grantedFolder, virtualFolder } from "./files";
import type { WorkerRequest, WorkerResponse } from "./protocol";
import { resetDatabase, sqliteAdapter } from "./sqlite";

declare const self: DedicatedWorkerGlobalScope;

const SCRIPT_TIMEOUT_MS = 3000;

/** Runs a JavaScript action in a throwaway worker with a hard timeout. */
const scriptAdapter: Adapters["script"] = {
  run(code, input) {
    const source = `
      self.onmessage = async (event) => {
        try {
          const fn = new Function("input", ${JSON.stringify(code)});
          const value = await fn(event.data);
          self.postMessage({ ok: true, value: value === undefined ? null : JSON.parse(JSON.stringify(value)) });
        } catch (error) {
          self.postMessage({ ok: false, error: String(error && error.message || error) });
        }
      };`;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    const sandbox = new Worker(url);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        sandbox.terminate();
        reject(new Error(`the script ran longer than ${SCRIPT_TIMEOUT_MS / 1000} s and was stopped`));
      }, SCRIPT_TIMEOUT_MS);
      sandbox.onmessage = (event: MessageEvent<{ ok: boolean; value?: unknown; error?: string }>) => {
        clearTimeout(timer);
        sandbox.terminate();
        URL.revokeObjectURL(url);
        if (event.data.ok) resolve(event.data.value);
        else reject(new Error(event.data.error));
      };
      sandbox.onerror = (event) => {
        clearTimeout(timer);
        sandbox.terminate();
        reject(new Error(event.message || "the script could not run"));
      };
      sandbox.postMessage(input);
    });
  },
};

let server: McpServer | null = null;

/** One adapters object for the worker's life: configure() swaps parts of it in place. */
const adapters: Adapters = {
  script: scriptAdapter,
  // Browsers enforce CORS; the studio adds no proxy.
  fetch: (input, init) => fetch(input, init),
  sql: sqliteAdapter,
  files: virtualFolder(),
  secrets: {},
};

function reply(message: WorkerResponse) {
  self.postMessage(message);
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (message.type === "load") {
    try {
      server = createServer(message.project, { adapters });
      reply({ id: message.id, type: "loaded" });
    } catch (error) {
      reply({ id: message.id, type: "error", error: (error as Error).message });
    }
    return;
  }
  if (message.type === "configure") {
    const { secrets, folder, resetDatabase: reset } = message.config;
    if (secrets) adapters.secrets = { ...secrets };
    if (folder !== undefined) adapters.files = folder ? grantedFolder(folder) : virtualFolder();
    if (reset) resetDatabase();
    reply({ id: message.id, type: "configured" });
    return;
  }
  if (message.type === "http") {
    if (!server) {
      reply({ id: message.id, type: "error", error: "No project loaded" });
      return;
    }
    const response = await handleHttpRequest(server, message.request);
    reply({ id: message.id, type: "http", response });
  }
};
