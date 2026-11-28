import { createServer, handleHttpRequest, loadProject, type McpServer } from "@mcp-studio/core";
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_PROJECT, MODEL_SCENARIOS, planReply } from "../src/lib/demo";
import { lintTool } from "../src/lib/lint";
import { explain } from "../src/lib/notes";
import { inferOutputSchema, relaxOptionalInputs } from "../src/lib/outputSchema";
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

  it("explains every exchange in plain English", async () => {
    const list = await runtime.send("tools/list");
    expect(explain(list).response).toMatch(/2 tools: get_weather, get_local_time; cache 1 min \(public\)/);
    const legacy = await runtime.sendRaw({ "Content-Type": "application/json" }, JSON.stringify({ jsonrpc: "2.0", id: 9, method: "initialize", params: {} }));
    const note = explain(legacy);
    expect(note.response).toContain("-32020");
    expect(note.detail).toContain("2025-era client");
    const modernInit = await runtime.send("initialize");
    expect(explain(modernInit).fix).toContain("Skip the handshake");
  });
});

describe("scripted host", () => {
  it("calls get_weather with the city", () => {
    expect(planReply("What's the weather in Pune?").call).toEqual({ name: "get_weather", arguments: { city: "Pune" } });
    expect(planReply("what time is it in New York right now").call).toEqual({ name: "get_local_time", arguments: { city: "New York" } });
  });

  it("asks for a city, or answers without a tool", () => {
    expect(planReply("is it going to rain?").call).toBeUndefined();
    expect(planReply("Tell me a joke").call).toBeUndefined();
  });

  it("has an answer among the options for every be-the-model scenario", () => {
    for (const s of MODEL_SCENARIOS) {
      expect(s.answer === "none" || s.tools.some((t) => t.name === s.answer)).toBe(true);
    }
  });
});

describe("linter", () => {
  it("rates a clear description as good", () => {
    const report = lintTool({
      name: "get_forecast",
      description: "Get the weather forecast for a city for the next few days. Use when the user asks about upcoming weather.",
      inputs: [{ name: "city", type: "string", required: true, description: "City name" }],
    });
    expect(report.level).toBe("good");
  });

  it("flags vague and empty descriptions", () => {
    expect(lintTool({ name: "do_stuff", description: "Handles various things.", inputs: [] }).level).toBe("poor");
    expect(lintTool({ name: "weather", description: "", inputs: [] }).level).not.toBe("good");
  });
});

describe("output schema inference", () => {
  const inputs = loadProject({
    formatVersion: 1,
    server: { name: "s" },
    tools: [
      {
        name: "t",
        description: "d",
        inputs: [
          { name: "city", type: "string", required: true },
          { name: "days", type: "integer" },
        ],
        action: { type: "template", text: "" },
      },
    ],
  }).tools[0]!.inputs;

  it("follows input types and literals", () => {
    const template = { city: "{{city}}", days: "{{days}}", label: "Forecast for {{city}}", source: "demo", ok: true };
    const schema = relaxOptionalInputs(inferOutputSchema(template, inputs), template, inputs);
    expect(schema).toEqual({
      type: "object",
      properties: { city: { type: "string" }, days: { type: "integer" }, label: { type: "string" }, source: { type: "string" }, ok: { type: "boolean" } },
      required: ["city", "label", "source", "ok"],
    });
  });
});
