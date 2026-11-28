import type { HttpRequestLike, HttpResponseLike } from "@mcp-studio/core";

export type WorkerRequest =
  | { id: number; type: "load"; project: unknown }
  | { id: number; type: "http"; request: HttpRequestLike & { headers: Record<string, string> } };

export type WorkerResponse =
  | { id: number; type: "loaded" }
  | { id: number; type: "http"; response: HttpResponseLike }
  | { id: number; type: "error"; error: string };
