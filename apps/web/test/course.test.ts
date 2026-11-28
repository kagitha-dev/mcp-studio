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
      for (const file of exportFiles(state, language)) {
        const target = join(process.env.EXPORT_OUT!, language, file.path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file.content);
      }
    }
  });
});
