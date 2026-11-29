import { createServer, handleHttpRequest, type McpServer } from "@mcp-studio/core";
import { beforeEach, describe, expect, it } from "vitest";
import { Runtime, wireLog, type Transport } from "../src/runtime/runtime";

function inProcess(): Transport {
  let server: McpServer | null = null;
  return {
    async load(project) {
      server = createServer(project);
    },
    async send(request) {
      return handleHttpRequest(server!, request);
    },
  };
}

const DEMO_PROJECT = {
  formatVersion: 1,
  server: { name: "demo-weather" },
  tools: [
    {
      name: "get_weather",
      description: "Current weather for a city",
      inputs: [{ name: "city", type: "string", required: true }],
      action: { type: "template", text: "It is sunny in {{city}}." },
    },
  ],
};

describe("Runtime", () => {
  let runtime: Runtime;
  beforeEach(async () => {
    wireLog.set([]);
    runtime = new Runtime("demo-weather", inProcess());
    await runtime.load(DEMO_PROJECT);
  });

  it("records a real exchange with headers, _meta and result", async () => {
    const exchange = await runtime.send("tools/call", { name: "get_weather", arguments: { city: "Pune" } }, "host");
    expect(exchange.kind).toBe("ok");
    expect(exchange.request.headers).toMatchObject({ "Mcp-Method": "tools/call", "Mcp-Name": "get_weather", "MCP-Protocol-Version": "2026-07-28" });
    expect((exchange.request.body as any).params._meta["io.modelcontextprotocol/protocolVersion"]).toBe("2026-07-28");
    expect((exchange.response.body as any).result.content[0].text).toContain("Pune");
    expect(wireLog.get()).toHaveLength(1);
  });

  it("classifies tool errors and protocol errors", async () => {
    const toolError = await runtime.send("tools/call", { name: "get_weather", arguments: {} });
    expect(toolError.kind).toBe("tool-error");
    const protocol = await runtime.sendRaw({ "Mcp-Method": "tools/list" }, JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }));
    expect(protocol.kind).toBe("protocol-error");
    expect(protocol.response.status).toBe(400);
  });
});
