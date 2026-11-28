import { createServer, handleHttpRequest, type McpServer } from "@mcp-studio/core";
import { describe, expect, it } from "vitest";
import { buildProject, freshCourse, identifier, previewReply, problem, serverSlug, toArguments } from "../src/course/state";
import { Runtime, resultOf, type Transport } from "../src/runtime/runtime";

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

describe("course chapter 1", () => {
  it("the starter server is valid and answers a real tools/call", async () => {
    const state = freshCourse();
    const built = buildProject(state);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const runtime = new Runtime(state.serverName, inProcess());
    await runtime.load(built.project);
    const exchange = await runtime.send("tools/call", { name: "greet", arguments: toArguments(state.inputs, { name: "Asha" }) }, "tester");
    expect(exchange.kind).toBe("ok");
    expect(resultOf(exchange)?.content[0].text).toBe("Hello, Asha! Welcome aboard.");
  });

  it("previews the reply with the example values", () => {
    expect(previewReply(freshCourse())).toBe("Hello, Asha! Welcome aboard.");
  });

  it("cleans names as they are typed", () => {
    expect(serverSlug("my weather server!")).toBe("my-weather-server");
    expect(identifier("get weather-now")).toBe("get_weather_now");
    expect(identifier("2nd try")).toBe("nd_try");
  });

  it("sends numbers as numbers", () => {
    expect(toArguments([{ name: "days", type: "number", example: "3" }], { days: "4" })).toEqual({ days: 4 });
  });

  it("explains what blocks each step in plain words", () => {
    const state = freshCourse();
    for (const step of [1, 2, 3, 4]) expect(problem(state, step)).toBeNull();
    expect(problem({ ...state, serverName: "" }, 1)).toMatch(/name/);
    expect(problem({ ...state, toolDescription: "hi" }, 2)).toMatch(/Describe/);
    expect(problem({ ...state, reply: "Hello, {{who}}!" }, 4)).toMatch(/no input called "who"/);
  });
});
