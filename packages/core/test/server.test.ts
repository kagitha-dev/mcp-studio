import { describe, expect, it } from "vitest";
import hello from "../examples/hello-world.json" with { type: "json" };
import { buildRequest, createServer, ErrorCode, META, PROTOCOL_VERSION, type JsonRpcResponse } from "../src/index.js";

const server = createServer(hello);

async function call(method: string, params: Record<string, unknown> = {}) {
  return (await server.handle(buildRequest(method, params, { id: 1 }))) as JsonRpcResponse;
}

function result(response: JsonRpcResponse) {
  if ("error" in response) throw new Error(`Unexpected error: ${JSON.stringify(response.error)}`);
  return response.result as Record<string, any>;
}

describe("server/discover", () => {
  it("advertises versions, capabilities, identity and cache hints", async () => {
    const r = result(await call("server/discover"));
    expect(r.resultType).toBe("complete");
    expect(r.supportedVersions).toEqual([PROTOCOL_VERSION]);
    expect(r.capabilities).toEqual({ tools: {}, resources: {}, prompts: {} });
    expect(r._meta[META.serverInfo]).toMatchObject({ name: "hello-world", version: "0.1.0" });
    expect(r.instructions).toContain("greet");
    expect(r.ttlMs).toBe(60000);
    expect(r.cacheScope).toBe("public");
  });
});

describe("per-request _meta", () => {
  it("rejects a request without _meta as Invalid params", async () => {
    const response = (await server.handle({ jsonrpc: "2.0", id: 7, method: "tools/list", params: {} })) as any;
    expect(response.id).toBe(7);
    expect(response.error.code).toBe(ErrorCode.InvalidParams);
  });

  it("rejects a missing clientCapabilities field", async () => {
    const response = (await server.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: { _meta: { [META.protocolVersion]: PROTOCOL_VERSION } },
    })) as any;
    expect(response.error.code).toBe(ErrorCode.InvalidParams);
  });

  it("answers an unknown version with UnsupportedProtocolVersion and the supported list", async () => {
    const response = (await server.handle(buildRequest("tools/list", {}, { id: 2, protocolVersion: "2025-11-25" }))) as any;
    expect(response.error.code).toBe(-32022);
    expect(response.error.data).toEqual({ supported: [PROTOCOL_VERSION], requested: "2025-11-25" });
  });

  it("does not know initialize, and says why", async () => {
    const response = (await call("initialize")) as any;
    expect(response.error.code).toBe(ErrorCode.MethodNotFound);
    expect(response.error.message).toContain("no initialize handshake");
  });

  it("returns no response for notifications", async () => {
    expect(await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });

  it("rejects malformed messages", async () => {
    const response = (await server.handle({ hello: "world" })) as any;
    expect(response.error.code).toBe(ErrorCode.InvalidRequest);
  });
});

describe("tools", () => {
  it("lists tool definitions in project order with cache hints", async () => {
    const r = result(await call("tools/list"));
    expect(r.resultType).toBe("complete");
    expect(r.ttlMs).toBeTypeOf("number");
    expect(r.cacheScope).toBe("public");
    expect(r.tools).toHaveLength(1);
    expect(r.tools[0]).toEqual({
      name: "greet",
      title: "Greet someone",
      description: "Greets a person by name. Use when the user asks to say hello to someone.",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Who to greet" },
          style: { type: "string", enum: ["friendly", "formal"], description: "Tone of the greeting", default: "friendly" },
        },
        required: ["name"],
        additionalProperties: false,
      },
      outputSchema: {
        type: "object",
        properties: { greeting: { type: "string" }, style: { type: "string" } },
        required: ["greeting"],
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    });
  });

  it("calls a template tool, applying defaults, with structured output", async () => {
    const r = result(await call("tools/call", { name: "greet", arguments: { name: "Pune" } }));
    expect(r.resultType).toBe("complete");
    expect(r.isError).toBeUndefined();
    expect(r.content).toEqual([{ type: "text", text: "Hello, Pune! (friendly)" }]);
    expect(r.structuredContent).toEqual({ greeting: "Hello, Pune!", style: "friendly" });
  });

  it("reports invalid input as a tool error the model can read", async () => {
    const r = result(await call("tools/call", { name: "greet", arguments: { style: "rude" } }));
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('missing required input "name"');
    expect(r.content[0].text).toContain("style");
  });

  it("returns the composed error case", async () => {
    const r = result(await call("tools/call", { name: "greet", arguments: { name: "  " } }));
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe("Tell me who to greet: the name was blank.");
  });

  it("treats an unknown tool as a protocol error", async () => {
    const response = (await call("tools/call", { name: "nope" })) as any;
    expect(response.error.code).toBe(ErrorCode.InvalidParams);
  });

  it("flags structured output that breaks the output schema", async () => {
    const broken = createServer({
      formatVersion: 1,
      server: { name: "broken" },
      tools: [
        {
          name: "count",
          description: "Counts",
          action: { type: "template", text: "ok", structured: { total: "not a number" } },
          outputSchema: { type: "object", properties: { total: { type: "number" } }, required: ["total"] },
        },
      ],
    });
    const response = (await broken.handle(buildRequest("tools/call", { name: "count" }, { id: 1 }))) as any;
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0].text).toContain("output schema");
  });
});

describe("resources and prompts", () => {
  it("lists and reads resources", async () => {
    const list = result(await call("resources/list"));
    expect(list.resources).toEqual([
      { uri: "studio://hello-world/readme", name: "readme", title: "About this server", mimeType: "text/markdown" },
    ]);
    const read = result(await call("resources/read", { uri: "studio://hello-world/readme" }));
    expect(read.contents[0].text).toContain("# Hello world");
    expect(read.ttlMs).toBeTypeOf("number");
    expect(read.cacheScope).toBe("public");
  });

  it("uses -32602 (not -32002) for a missing resource", async () => {
    const response = (await call("resources/read", { uri: "studio://missing" })) as any;
    expect(response.error.code).toBe(-32602);
    expect(response.error.data).toEqual({ uri: "studio://missing" });
  });

  it("renders prompts and enforces required arguments", async () => {
    const r = result(await call("prompts/get", { name: "welcome", arguments: { teammate: "Asha" } }));
    expect(r.messages).toEqual([{ role: "user", content: { type: "text", text: "Write a short welcome note for Asha." } }]);
    const missing = (await call("prompts/get", { name: "welcome", arguments: {} })) as any;
    expect(missing.error.code).toBe(ErrorCode.InvalidParams);
  });

  it("answers Method not found for features the project lacks", async () => {
    const toolsOnly = createServer({ formatVersion: 1, server: { name: "t" } });
    const response = (await toolsOnly.handle(buildRequest("prompts/list", {}, { id: 1 }))) as any;
    expect(response.error.code).toBe(ErrorCode.MethodNotFound);
  });
});
