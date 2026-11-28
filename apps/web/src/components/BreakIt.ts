/**
 * Break-it requests: deliberately wrong messages that show how a 2026-07-28
 * server defends itself. Each is sent raw, exactly as described.
 */
import { buildHeaders, buildRequest, PROTOCOL_VERSION } from "@mcp-studio/core";
import { learner } from "../runtime/instances";
import type { Exchange } from "../runtime/runtime";

export interface BreakItCase {
  id: string;
  label: string;
  what: string;
  run(toolName: string): Promise<Exchange>;
}

const send = (headers: Record<string, string>, body: unknown) => learner().sendRaw(headers, typeof body === "string" ? body : JSON.stringify(body), "inspector");

export const BREAK_IT: BreakItCase[] = [
  {
    id: "legacy",
    label: "Old client: initialize",
    what: "A 2025-era client opens with an initialize handshake and none of the new headers.",
    run: () =>
      send(
        { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "old-client", version: "1.0.0" } },
        },
      ),
  },
  {
    id: "initialize-modern",
    label: "initialize, modern headers",
    what: "The same handshake, sent with correct 2026-07-28 headers and _meta.",
    run: () => {
      const request = buildRequest("initialize", { capabilities: {} });
      return send(buildHeaders(request), request);
    },
  },
  {
    id: "no-name",
    label: "Forget Mcp-Name",
    what: "A tools/call without the Mcp-Name header.",
    run: (tool) => {
      const request = buildRequest("tools/call", { name: tool, arguments: {} });
      const { "Mcp-Name": _omit, ...headers } = buildHeaders(request);
      return send(headers, request);
    },
  },
  {
    id: "mismatch",
    label: "Header says one tool, body another",
    what: "Mcp-Name names a different tool than the body. A gateway routing on the header would be fooled.",
    run: (tool) => {
      const request = buildRequest("tools/call", { name: tool, arguments: {} });
      return send({ ...buildHeaders(request), "Mcp-Name": "delete_everything" }, request);
    },
  },
  {
    id: "old-version",
    label: "Old protocol version",
    what: "A request that declares protocol version 2025-11-25 in _meta and in the header.",
    run: () => {
      const request = buildRequest("tools/list", {}, { protocolVersion: "2025-11-25" });
      return send(buildHeaders(request), request);
    },
  },
  {
    id: "no-meta",
    label: "No _meta",
    what: "Correct headers, but the body has no _meta: the server cannot tell the version or capabilities.",
    run: () =>
      send(
        { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL_VERSION, "Mcp-Method": "tools/list" },
        { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
      ),
  },
  {
    id: "unknown-tool",
    label: "Call a tool that doesn't exist",
    what: "A well-formed tools/call for a tool the server never listed.",
    run: () => {
      const request = buildRequest("tools/call", { name: "does_not_exist", arguments: {} });
      return send(buildHeaders(request), request);
    },
  },
];
