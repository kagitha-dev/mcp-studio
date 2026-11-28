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

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { exportFiles, PINNED, replyParts } from "../src/course/exportCode";

describe("code export", () => {
  const state = freshCourse();

  it("writes a Python project on the official SDK", () => {
    const files = Object.fromEntries(exportFiles(state, "python").map((f) => [f.path, f.content]));
    expect(Object.keys(files).sort()).toEqual(["README.md", "requirements.txt", "server.py"]);
    expect(files["requirements.txt"]).toBe(`mcp==${PINNED.pythonSdk}\n`);
    expect(files["server.py"]).toContain('mcp = MCPServer("my-first-server", version="0.1.0")');
    expect(files["server.py"]).toContain("def greet(name: str) -> str:");
    expect(files["server.py"]).toContain('return f"Hello, {name}! Welcome aboard."');
  });

  it("writes a Java project on the official SDK", () => {
    const files = Object.fromEntries(exportFiles(state, "java").map((f) => [f.path, f.content]));
    expect(Object.keys(files).sort()).toEqual(["README.md", "pom.xml", "src/main/java/studio/Main.java"]);
    expect(files["pom.xml"]).toContain(`<version>${PINNED.javaSdk}</version>`);
    const main = files["src/main/java/studio/Main.java"]!;
    expect(main).toContain('Tool.builder("greet", Map.of(');
    expect(main).toContain('"Hello, " + text(request.arguments().get("name")) + "! Welcome aboard."');
  });

  it("keeps awkward replies safe in code", () => {
    const tricky = { ...state, inputs: [...state.inputs, { name: "days", type: "number" as const, example: "3" }], reply: '{{name | upper}} said "hi" {x}\nfor {{days}} days {{nope}}' };
    expect(replyParts(tricky)).toHaveLength(5);
    const python = exportFiles(tricky, "python")[0]!.content;
    expect(python).toContain('return name.upper() + " said \\"hi\\" {x}\\nfor " + f"{days:g}" + " days " + "{{nope}}"');
    expect(python).toContain("def greet(name: str, days: float) -> str:");
    const java = exportFiles(tricky, "java")[0]!.content;
    expect(java).toContain('"" + text(request.arguments().get("name")).toUpperCase() + " said \\"hi\\" {x}\\nfor "');
  });

  it("writes client projects that send the three messages from chapter 2", () => {
    const python = Object.fromEntries(exportFiles(state, "python", "client").map((f) => [f.path, f.content]));
    expect(Object.keys(python).sort()).toEqual(["README.md", "client.py", "requirements.txt"]);
    expect(python["client.py"]).toContain('me = Implementation(name="my-first-client", version="0.1.0")');
    expect(python["client.py"]).toContain('result = await client.call_tool("greet", {"name": "Asha"})');
    const java = Object.fromEntries(exportFiles(state, "java", "client").map((f) => [f.path, f.content]));
    expect(java["src/main/java/studio/Client.java"]).toContain('.arguments(Map.of("name", "Asha"))');
    expect(java["pom.xml"]).toContain("<exec.mainClass>studio.Client</exec.mainClass>");
    expect(java["pom.xml"]).not.toContain("jetty");
  });

  it("refuses names that code already uses", () => {
    expect(problem({ ...state, toolName: "class" }, 2)).toMatch(/Pick a different name/);
    expect(problem({ ...state, inputs: [{ name: "from", type: "string", example: "" }] }, 3)).toMatch(/Pick a different name/);
  });

  it("zips and unzips cleanly", () => {
    const entries: Record<string, Uint8Array> = {};
    for (const file of exportFiles(state, "java")) entries[`x/${file.path}`] = strToU8(file.content);
    const back = unzipSync(zipSync(entries));
    expect(strFromU8(back["x/pom.xml"]!)).toContain("jetty-ee11-servlet");
  });

  // CI sets EXPORT_OUT, then installs, builds and calls the generated projects for real.
  it.runIf(Boolean(process.env.EXPORT_OUT))("writes the sample projects to disk", () => {
    for (const language of ["python", "java"] as const) {
      for (const kind of ["server", "client"] as const) {
        for (const file of exportFiles(state, language, kind)) {
          const target = join(process.env.EXPORT_OUT!, kind === "server" ? language : `${language}-client`, file.path);
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, file.content);
        }
      }
    }
  });
});

import { introduction, sampleRequest, sendAsClient, toolsSeen } from "../src/course/client";
import { clientProblem, clientUnlocked, DONE_STEP } from "../src/course/state";

describe("course chapter 2: the client", () => {
  const state = { ...freshCourse(), step: DONE_STEP, clientName: "asha-client" };
  const runtime = () => new Runtime(state.serverName, inProcess());

  it("opens only after chapter 1 is done", () => {
    expect(clientUnlocked(freshCourse())).toBe(false);
    expect(clientUnlocked(state)).toBe(true);
  });

  it("signs every message with the learner's client name", async () => {
    const exchange = await sendAsClient(state, "server/discover", {}, runtime());
    expect(exchange.kind).toBe("ok");
    expect((exchange.request.body as any).params._meta["io.modelcontextprotocol/clientInfo"]).toEqual({ name: "asha-client", version: "0.1.0" });
    expect(introduction(exchange)).toBe("I'm my-first-server, version 0.1.0. I speak MCP 2026-07-28. I offer: tools.");
  });

  it("learns the tool and its inputs from tools/list alone", async () => {
    const exchange = await sendAsClient(state, "tools/list", {}, runtime());
    expect(toolsSeen(resultOf(exchange))).toEqual([
      { name: "greet", description: state.toolDescription, inputs: [{ name: "name", type: "text", hint: "For example: Asha", required: true }] },
    ]);
  });

  it("calls the tool", async () => {
    const exchange = await sendAsClient(state, "tools/call", { name: "greet", arguments: { name: "Ravi" } }, runtime());
    expect(resultOf(exchange)?.content[0].text).toBe("Hello, Ravi! Welcome aboard.");
  });

  it("shows the same request it sends", () => {
    const request = sampleRequest(state, "tools/list");
    expect(request.method).toBe("tools/list");
    expect((request.params as any)._meta["io.modelcontextprotocol/protocolVersion"]).toBe("2026-07-28");
  });

  it("asks the learner to send each message before moving on", () => {
    expect(clientProblem(state, 2)).toMatch(/Send/);
    expect(clientProblem({ ...state, clientSent: ["server/discover"] }, 2)).toBeNull();
    expect(clientProblem(state, 4)).toBeNull();
    expect(clientProblem(state, 6)).toMatch(/Send/);
    expect(clientProblem({ ...state, clientSent: ["error"] }, 6)).toBeNull();
  });

  it("answers a call for a missing tool with an error, not a crash", async () => {
    const exchange = await sendAsClient(state, "tools/call", { name: "fly_to_the_moon", arguments: {} }, runtime());
    expect(exchange.kind).toBe("protocol-error");
    expect((exchange.response.body as any).error.message).toBe("Unknown tool: fly_to_the_moon");
  });
});

import { CLIENT_DONE_STEP, hostProblem, hostUnlocked } from "../src/course/state";

describe("course chapter 3: the host", () => {
  const ready = { ...freshCourse(), step: DONE_STEP, clientStep: CLIENT_DONE_STEP };

  it("opens only after chapters 1 and 2 are done", () => {
    expect(hostUnlocked(freshCourse())).toBe(false);
    expect(hostUnlocked({ ...freshCourse(), step: DONE_STEP })).toBe(false);
    expect(hostUnlocked(ready)).toBe(true);
  });

  it("walks the learner through each job of the host in order", () => {
    expect(hostProblem(ready, 1)).toBeNull();
    expect(hostProblem(ready, 2)).toMatch(/Connect/);
    expect(hostProblem({ ...ready, hostConnected: true }, 2)).toBeNull();
    expect(hostProblem({ ...ready, ask: "" }, 3)).toMatch(/person/);
    expect(hostProblem(ready, 4)).toMatch(/choices/);
    expect(hostProblem(ready, 5)).toMatch(/Send/);
    expect(hostProblem({ ...ready, hostResult: "Hello, Ravi!" }, 6)).toMatch(/reply/);
    expect(hostProblem({ ...ready, hostResult: "Hello, Ravi!", hostAnswer: "Hello, Ravi!" }, 6)).toBeNull();
    expect(hostProblem(ready, 7)).toBeNull();
  });
});
