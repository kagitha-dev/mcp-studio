import { createServer, handleHttpRequest, parseProject, type McpServer } from "@mcp-studio/core";
import { describe, expect, it } from "vitest";
import { blueprint } from "../src/course/blueprint";
import { allTools, buildProject, dataProblem, freshCourse, identifier, previewReply, problem, serverSlug, toArguments, toolProblem, weatherTool } from "../src/course/state";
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

  // A server with every kind of tool: the first one, one more the learner wrote, and the weather tool.
  const full = {
    ...state,
    extraTools: [
      { name: "add_up", description: "Adds two numbers together.", inputs: [{ name: "a", type: "number" as const, example: "2" }, { name: "b", type: "number" as const, example: "3" }], reply: "{{a}} plus {{b}}", ask: "What is 2 plus 3?" },
      weatherTool(["greet", "add_up"]),
    ],
  };

  it("writes every tool into the Python server", () => {
    const python = exportFiles(full, "python")[0]!.content;
    expect(python).toContain("def greet(name: str) -> str:");
    expect(python).toContain("def add_up(a: float, b: float) -> str:");
    expect(python).toContain("def get_weather(city: str) -> str:");
    expect(python).toContain('        places = _ask("https://geocoding-api.open-meteo.com/v1/search", name=city, count=1).get("results")');
    expect(python).toContain("from urllib.request import urlopen");
    expect(exportFiles(state, "python")[0]!.content).not.toContain("urllib");
  });

  it("writes every tool into the Java server", () => {
    const java = exportFiles(full, "java")[0]!.content;
    expect(java).toContain("ToolsPage.of(List.of(this.greet.definition(), this.add_up.definition(), this.get_weather.definition()))");
    expect(java).toContain('if ("add_up".equals(name)) return this.add_up;');
    expect(java).toContain('TextContent.builder(weather(text(request.arguments().get("city"))))');
    expect(java).toContain('Pattern.compile("\\"" + name + "\\"\\\\s*:\\\\s*(-?[0-9.]+)")');
    expect(exportFiles(state, "java")[0]!.content).not.toContain("HttpClient");
  });

  it("tells the learner how to plug the server into real AI apps", () => {
    const readme = exportFiles(full, "python").find((file) => file.path === "README.md")!.content;
    expect(readme).toContain("3 tools: `greet`, `add_up` and `get_weather`");
    expect(readme).toContain("claude mcp add --transport http my-first-server http://127.0.0.1:8000/mcp");
  });

  // CI sets EXPORT_OUT, then installs, builds and calls the generated projects for real.
  it.runIf(Boolean(process.env.EXPORT_OUT))("writes the sample projects to disk", () => {
    for (const language of ["python", "java"] as const) {
      for (const kind of ["server", "client"] as const) {
        // The server sample carries every kind of tool, so CI compiles and starts all of them.
        for (const file of exportFiles(kind === "server" ? full : state, language, kind)) {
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

describe("more than one tool", () => {
  const extra = { name: "shout", description: "Repeats a word in capital letters.", inputs: [{ name: "word", type: "string" as const, example: "hi" }], reply: "{{word | upper}}!", ask: "Shout the word hi." };
  const state = { ...freshCourse(), step: DONE_STEP, extraTools: [extra] };

  it("lists and runs every tool on the server", async () => {
    const runtime = new Runtime(state.serverName, inProcess());
    const listed = await sendAsClient(state, "tools/list", {}, runtime);
    expect(toolsSeen(resultOf(listed)).map((tool) => tool.name)).toEqual(["greet", "shout"]);
    const called = await sendAsClient(state, "tools/call", { name: "shout", arguments: { word: "hi" } }, runtime);
    expect(resultOf(called)?.content[0].text).toBe("HI!");
  });

  it("checks a new tool before it is added", () => {
    expect(toolProblem(extra, ["greet"])).toBeNull();
    expect(toolProblem(extra, ["greet", "shout"])).toMatch(/already has a tool/);
    expect(toolProblem({ ...extra, reply: "{{nope}}" }, [])).toMatch(/no input called "nope"/);
    expect(toolProblem({ ...extra, name: "class" }, [])).toMatch(/Pick a different name/);
    expect(problem({ ...state, toolName: "shout" }, 2)).toMatch(/already has a tool/);
  });
});

describe("a tool that fetches real data", () => {
  const state = { ...freshCourse(), step: DONE_STEP, extraTools: [weatherTool(["greet"])] };

  /** Stands in for the weather service, and records what it was asked. */
  function withService(places: unknown[] | undefined) {
    const asked: string[] = [];
    const fakeFetch = (async (url: string) => {
      asked.push(url);
      if (url.includes("geocoding")) return new Response(JSON.stringify(places ? { results: places } : {}), { status: 200 });
      return new Response(JSON.stringify({ current_units: { temperature_2m: "°C" }, current: { temperature_2m: 27.4, wind_speed_10m: 5.2 } }), { status: 200 });
    }) as unknown as typeof fetch;
    let server: McpServer | null = null;
    const transport: Transport = {
      async load(project) {
        server = createServer(project, { adapters: { fetch: fakeFetch } });
      },
      async send(request) {
        return handleHttpRequest(server!, request);
      },
    };
    return { asked, runtime: new Runtime(state.serverName, transport) };
  }

  it("finds the city, then asks for the weather there", async () => {
    const { asked, runtime } = withService([{ name: "Pune", latitude: 18.52, longitude: 73.86 }]);
    const exchange = await sendAsClient(state, "tools/call", { name: "get_weather", arguments: { city: "Pune city" } }, runtime);
    expect(asked).toEqual([
      "https://geocoding-api.open-meteo.com/v1/search?name=Pune%20city&count=1",
      "https://api.open-meteo.com/v1/forecast?latitude=18.52&longitude=73.86&current=temperature_2m,wind_speed_10m",
    ]);
    expect(resultOf(exchange)?.content[0].text).toBe("It is 27.4°C in Pune city right now, with wind at 5.2 km/h.");
  });

  it("says so when the city is not found, without a second request", async () => {
    const { asked, runtime } = withService(undefined);
    const exchange = await sendAsClient(state, "tools/call", { name: "get_weather", arguments: { city: "Nowhereville" } }, runtime);
    expect(asked).toHaveLength(1);
    expect(resultOf(exchange)?.content[0].text).toBe("I couldn't find a place called Nowhereville.");
  });

  it("keeps its name clear of a tool the learner already has", () => {
    expect(weatherTool(["get_weather"]).name).toBe("get_live_weather");
    expect(allTools(state).map((tool) => tool.name)).toEqual(["greet", "get_weather"]);
  });

  it("asks the learner to add and run it before moving on", () => {
    expect(dataProblem(freshCourse(), 2)).toMatch(/Add the tool/);
    expect(dataProblem(state, 2)).toBeNull();
    expect(dataProblem(state, 3)).toMatch(/Run/);
    expect(dataProblem({ ...state, weatherRan: true }, 3)).toBeNull();
  });
});

import { GALLERY } from "../src/course/gallery";
import { virtualFolder } from "../src/runtime/files";

describe("real servers", () => {
  const call = async (id: string, name: string, args: Record<string, unknown>, rows: Record<string, unknown>[] = []) => {
    const server = createServer(GALLERY.find((item) => item.id === id)!.project, {
      adapters: { files: virtualFolder(), sql: { query: async () => ({ rows }) } },
    });
    const runtime = new Runtime(id, { load: async () => undefined, send: async (request) => handleHttpRequest(server, request) });
    return runtime.send("tools/call", { name, arguments: args });
  };

  it("are all valid servers, with an example for every required input", () => {
    for (const server of GALLERY) {
      const built = parseProject(server.project);
      expect(built.ok, server.id).toBe(true);
      if (!built.ok) continue;
      for (const tool of built.project.tools) {
        for (const input of tool.inputs.filter((item) => item.required)) expect(server.examples[tool.name]?.[input.name], `${tool.name}.${input.name}`).toBeTruthy();
      }
      if (server.lesson.attempt) expect(built.project.tools.map((tool) => tool.name)).toContain(server.lesson.attempt.call.name);
    }
  });

  it("the file server lists, reads and searches its sample folder", async () => {
    expect(resultOf(await call("files", "list_files", {}))?.content[0].text).toContain("notes/");
    expect(resultOf(await call("files", "read_file", GALLERY[0]!.examples.read_file!))?.content[0].text).toContain("Planning");
    expect(resultOf(await call("files", "search_files", { query: "pricing" }))?.content[0].text).toContain("notes/2026-11-25-retro.md");
  });

  it("the file server refuses to leave its folder", async () => {
    const exchange = await call("files", "read_file", GALLERY[0]!.lesson.attempt!.call.arguments);
    expect(exchange.kind).toBe("tool-error");
    expect(resultOf(exchange)?.content[0].text).toMatch(/may not leave the shared folder/);
  });

  it("the database server reads, and refuses to delete", async () => {
    const read = await call("database", "run_query", GALLERY[1]!.examples.run_query!, [{ name: "Asha Rao", city: "Pune" }]);
    expect(read.kind).toBe("ok");
    expect(resultOf(read)?.content[0].text).toContain("Asha Rao");
    const wipe = await call("database", "run_query", GALLERY[1]!.lesson.attempt!.call.arguments);
    expect(wipe.kind).toBe("tool-error");
    expect(resultOf(wipe)?.content[0].text).toMatch(/read-only/);
  });
});

describe("links back to kagitha", () => {
  it("tags links to the main site with this lab as the source, and keeps the anchor last", async () => {
    const { siteLink, VIDEOS, watchLink } = await import("../src/kagitha/links");
    expect(siteLink("/lab", "strip-labs")).toBe("https://kagitha.com/lab?utm_source=mcp-studio&utm_medium=lab&utm_content=strip-labs");
    expect(siteLink("/", "strip-newsletter", "#subscribe").endsWith("utm_content=strip-newsletter#subscribe")).toBe(true);
    for (const video of VIDEOS) expect(watchLink(video)).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  });
});

describe("the picture of what is being built", () => {
  it("starts as a server with no tools, and gains a piece at each step", () => {
    const state = freshCourse();
    expect(blueprint(state, "server")).toMatchObject({ server: { name: "my-first-server", tools: [], working: false }, client: null, host: null, person: null, service: false });
    expect(blueprint({ ...state, step: 2 }, "server").server.tools).toEqual([{ name: "greet", inputs: null, reply: null, real: false }]);
    expect(blueprint({ ...state, step: 3 }, "server").server.tools[0]).toMatchObject({ inputs: ["name"], reply: null });
    expect(blueprint({ ...state, step: 4 }, "server").server.tools[0]?.reply).toBe("Hello, Asha! Welcome aboard.");
    expect(blueprint({ ...state, step: 5, ran: true }, "server").server.working).toBe(true);
  });

  it("follows the name as the learner types it", () => {
    expect(blueprint({ ...freshCourse(), serverName: "My_Weather_Server" }, "server").server.name).toBe("My_Weather_Server");
  });

  it("adds the client in chapter 2, with the messages it has sent", () => {
    const done = { ...freshCourse(), step: 6 };
    expect(blueprint(done, "server").client).toBeNull();
    expect(blueprint(done, "client").client).toEqual({ name: "my-first-client", sent: [] });
    expect(blueprint({ ...done, clientStep: 4, clientSent: ["tools/list", "server/discover"] }, "client").client?.sent).toEqual(["server/discover", "tools/list"]);
  });

  it("adds the host, then the person, in chapter 3", () => {
    const state = { ...freshCourse(), step: 6, clientStep: 7 };
    expect(blueprint(state, "client").host).toBeNull();
    expect(blueprint(state, "host")).toMatchObject({ host: { name: "my-first-app", connected: false }, person: null });
    expect(blueprint({ ...state, hostStep: 3, hostConnected: true }, "host")).toMatchObject({ host: { connected: true }, person: { ask: "Please say hello to Ravi.", answer: null } });
    expect(blueprint({ ...state, hostStep: 6, hostAnswer: "Done!" }, "host").person?.answer).toBe("Done!");
  });

  it("shows added tools and the outside service once the weather tool is on the server", () => {
    const state = { ...freshCourse(), step: 6 };
    const withWeather = blueprint({ ...state, extraTools: [weatherTool([])] }, "service");
    expect(withWeather.service).toBe(true);
    expect(withWeather.server.tools.map((tool) => tool.name)).toEqual(["greet", "get_weather"]);
    expect(withWeather.server.tools[1]?.real).toBe(true);
    expect(blueprint(state, "service").service).toBe(false);
  });
});
