import type { HttpRequestLike, HttpResponseLike } from "@mcp-studio/core";

export interface WorkerConfig {
  /** Secrets kept in the learner's browser, usable in HTTP headers only. */
  secrets?: Record<string, string>;
  /** A real folder for file actions, or null for the sample files. */
  folder?: FileSystemDirectoryHandle | null;
  /** Throw away changes and reseed the sample shop database. */
  resetDatabase?: boolean;
}

export type WorkerRequest =
  | { id: number; type: "load"; project: unknown }
  | { id: number; type: "configure"; config: WorkerConfig }
  | { id: number; type: "http"; request: HttpRequestLike & { headers: Record<string, string> } };

export type WorkerResponse =
  | { id: number; type: "loaded" }
  | { id: number; type: "configured" }
  | { id: number; type: "http"; response: HttpResponseLike }
  | { id: number; type: "error"; error: string };
