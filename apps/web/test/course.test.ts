import { createServer, handleHttpRequest, parseProject, type McpServer } from "@mcp-studio/core";
import { describe, expect, it } from "vitest";
import { blueprint } from "../src/course/blueprint";
import { allTools, buildProject, dataProblem, freshCourse, GITHUB_START, GREETING_START, githubAsk, identifier, previewReply, problem, serverSlug, toArguments, toolProblem, weatherTool } from "../src/course/state";
import { Runtime, resultOf, type Transport } from "../src/runtime/runtime";

/** The course as it was before the GitHub tool: a first tool that fills in a sentence. Still offered as "start simpler". */
const greeting = () => ({ ...freshCourse(), ...GREETING_START, inputs: GREETING_START.inputs.map((input) => ({ ...input })), fields: [...GREETING_START.fields] });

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
    const state = greeting();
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
    expect(previewReply(greeting())).toBe("Hello, Asha! Welcome aboard.");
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
    const state = greeting();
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
  const state = greeting();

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
  const state = { ...greeting(), step: DONE_STEP, clientName: "asha-client" };
  const runtime = () => new Runtime(state.serverName, inProcess());

  it("opens only after chapter 1 is done", () => {
    expect(clientUnlocked(greeting())).toBe(false);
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
  const ready = { ...greeting(), step: DONE_STEP, clientStep: CLIENT_DONE_STEP };

  it("opens only after chapters 1 and 2 are done", () => {
    expect(hostUnlocked(greeting())).toBe(false);
    expect(hostUnlocked({ ...greeting(), step: DONE_STEP })).toBe(false);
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
  const state = { ...greeting(), step: DONE_STEP, extraTools: [extra] };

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
  const state = { ...greeting(), step: DONE_STEP, extraTools: [weatherTool(["greet"])] };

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
    expect(dataProblem(greeting(), 2)).toMatch(/Add the tool/);
    expect(dataProblem(state, 2)).toBeNull();
    expect(dataProblem(state, 3)).toMatch(/Run/);
    expect(dataProblem({ ...state, weatherRan: true }, 3)).toBeNull();
  });
});

import { GALLERY } from "../src/course/realServers";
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
    const state = greeting();
    expect(blueprint(state, "server")).toMatchObject({ server: { name: "my-first-server", tools: [], working: false }, client: null, host: null, person: null, service: false });
    expect(blueprint({ ...state, step: 2 }, "server").server.tools).toEqual([{ name: "greet", inputs: null, reply: null, real: false }]);
    expect(blueprint({ ...state, step: 3 }, "server").server.tools[0]).toMatchObject({ inputs: ["name"], reply: null });
    expect(blueprint({ ...state, step: 4 }, "server").server.tools[0]?.reply).toBe("Hello, Asha! Welcome aboard.");
    expect(blueprint({ ...state, step: 5, ran: true }, "server").server.working).toBe(true);
  });

  it("follows the name as the learner types it", () => {
    expect(blueprint({ ...greeting(), serverName: "My_Weather_Server" }, "server").server.name).toBe("My_Weather_Server");
  });

  it("adds the client in chapter 2, with the messages it has sent", () => {
    const done = { ...greeting(), step: DONE_STEP };
    expect(blueprint(done, "server").client).toBeNull();
    expect(blueprint(done, "client").client).toEqual({ name: "my-first-client", sent: [] });
    expect(blueprint({ ...done, clientStep: 4, clientSent: ["tools/list", "server/discover"] }, "client").client?.sent).toEqual(["server/discover", "tools/list"]);
  });

  it("adds the host, then the person, in chapter 3", () => {
    const state = { ...greeting(), step: DONE_STEP, clientStep: 7 };
    expect(blueprint(state, "client").host).toBeNull();
    expect(blueprint(state, "host")).toMatchObject({ host: { name: "my-first-app", connected: false }, person: null });
    expect(blueprint({ ...state, hostStep: 3, hostConnected: true }, "host")).toMatchObject({ host: { connected: true }, person: { ask: "Please say hello to Ravi.", answer: null } });
    expect(blueprint({ ...state, hostStep: 6, hostAnswer: "Done!" }, "host").person?.answer).toBe("Done!");
  });

  it("shows added tools and the outside service once the weather tool is on the server", () => {
    const state = { ...greeting(), step: DONE_STEP };
    const withWeather = blueprint({ ...state, extraTools: [weatherTool([])] }, "service");
    expect(withWeather.service).toBe(true);
    expect(withWeather.server.tools.map((tool) => tool.name)).toEqual(["greet", "get_weather"]);
    expect(withWeather.server.tools[1]?.real).toBe(true);
    expect(blueprint(state, "service").service).toBe(false);
  });
});

import { DEMO_USER, SAVED_REPOS, listed, namesIn, troubleIn, troubleWords, writeReply } from "../src/course/github";
import { CHAPTER_1_STEPS, restoreFrom } from "../src/course/state";

describe("chapter 1 with the GitHub tool", () => {
  const github = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  const call = async (state: ReturnType<typeof freshCourse>, doFetch: typeof fetch, username = "asha") => {
    const built = buildProject(state);
    if (!built.ok) throw new Error(built.issues[0]?.message);
    const server = createServer(built.project, { adapters: { fetch: doFetch } });
    const transport: Transport = { async load() {}, send: (request) => handleHttpRequest(server, request) };
    return new Runtime(state.serverName, transport).send("tools/call", { name: state.toolName, arguments: { username } }, "tester");
  };
  const repos = [
    { name: "one", full_name: "asha/one", language: "Java", stargazers_count: 3, description: "First", html_url: "https://github.com/asha/one", owner: { login: "asha" } },
    { name: "two", full_name: "asha/two", language: null, stargazers_count: 0, description: null, html_url: "https://github.com/asha/two", owner: { login: "asha" } },
  ];

  it("starts with a tool that lists a GitHub user's projects, and an opener before step 1", () => {
    const state = freshCourse();
    expect(state).toMatchObject({ opened: false, step: 1, toolName: "list_repos", source: "github", ask: githubAsk("kagitha-dev") });
    expect(GITHUB_START.inputs[0]).toMatchObject({ name: "username", example: DEMO_USER });
    for (const step of [1, 2, 3, 4]) expect(problem(state, step)).toBeNull();
    expect(CHAPTER_1_STEPS).toBe(6);
  });

  it("asks GitHub and replies with one line for each project", async () => {
    let asked = "";
    const exchange = await call(freshCourse(), (async (url: string) => ((asked = url), new Response(JSON.stringify(repos)))) as unknown as typeof fetch);
    expect(asked).toBe("https://api.github.com/users/asha/repos?sort=updated&per_page=10");
    expect(exchange.kind).toBe("ok");
    expect(resultOf(exchange)?.content[0].text).toBe("Projects by asha on GitHub, most recently updated first:\none | Java | stars: 3 | First\ntwo | - | stars: 0 | -");
  });

  it("sends back only the details the learner ticked", async () => {
    const exchange = await call({ ...freshCourse(), fields: ["link"] }, github(200, repos));
    expect(resultOf(exchange)?.content[0].text).toContain("one | https://github.com/asha/one\ntwo | https://github.com/asha/two");
  });

  it("previews exactly what the server will reply", async () => {
    const state = freshCourse();
    const exchange = await call(state, github(200, repos));
    expect(writeReply(repos, state.fields, "asha")).toBe(resultOf(exchange)?.content[0].text);
    expect(namesIn(writeReply(SAVED_REPOS, state.fields, DEMO_USER))).toEqual(SAVED_REPOS.map((repo) => repo.name));
    expect(listed(["a", "b", "c"])).toBe("a, b and c");
  });

  it("says so when the user has no projects", async () => {
    const exchange = await call(freshCourse(), github(200, []));
    expect(resultOf(exchange)?.content[0].text).toBe("asha has no public projects on GitHub.");
  });

  it("explains a wrong username and a used-up allowance in plain words", async () => {
    const missing = await call(freshCourse(), github(404, { message: "Not Found" }), "nobody");
    expect(missing.kind).toBe("tool-error");
    expect(troubleIn(resultOf(missing)?.content[0].text)).toBe("missing");
    expect(troubleWords("missing", "nobody")).toMatch(/no user called "nobody"/);
    const limited = await call(freshCourse(), github(403, { message: "API rate limit exceeded for 1.2.3.4." }));
    expect(troubleIn(resultOf(limited)?.content[0].text)).toBe("limit");
  });

  it("needs a username input to ask GitHub, and lets the learner switch to a sentence", () => {
    const state = freshCourse();
    expect(problem({ ...state, inputs: [] }, 4)).toMatch(/called "username"/);
    expect(problem({ ...state, inputs: [], source: "sentence", reply: "Hello!" }, 4)).toBeNull();
  });

  it("asks the learner to run the tool, then to see a vague description fail", () => {
    const state = freshCourse();
    expect(problem(state, 5)).toMatch(/Send it/);
    expect(problem({ ...state, ran: true }, 5)).toBeNull();
    expect(problem(state, 6)).toMatch(/choice/);
    expect(problem({ ...state, sawVague: true }, 6)).toBeNull();
  });

  it("shows GitHub as the outside service from the step that sets it up", () => {
    const state = freshCourse();
    expect(blueprint({ ...state, step: 3 }, "server")).toMatchObject({ service: false });
    const at4 = blueprint({ ...state, step: 4 }, "server");
    expect(at4).toMatchObject({ service: true, serviceName: "GitHub" });
    expect(at4.server.tools[0]).toMatchObject({ name: "list_repos", reply: null, real: true });
    expect(blueprint({ ...state, step: DONE_STEP, extraTools: [weatherTool([])] }, "service").serviceName).toBe("GitHub and Today's weather");
  });

  it("keeps what a learner made before the GitHub tool existed", () => {
    const old = { ...greeting(), v: 3 } as Record<string, unknown>;
    for (const key of ["opened", "source", "fields", "sawVague"]) delete old[key];
    expect(restoreFrom({ ...old, step: 6 })).toMatchObject({ step: DONE_STEP, source: "sentence", toolName: "greet", opened: true, sawVague: true });
    expect(restoreFrom({ ...old, step: 3 })).toMatchObject({ step: 3, source: "sentence", opened: true });
    // Someone who had not started gets the new course.
    expect(restoreFrom({ ...old, step: 1 })).toMatchObject({ toolName: "list_repos", opened: false });
    expect(restoreFrom(null)).toEqual(freshCourse());
  });

  it("writes the GitHub tool into the Python and Java servers", () => {
    const state = freshCourse();
    const python = exportFiles(state, "python")[0]!.content;
    expect(python).toContain("def list_repos(username: str) -> str:");
    expect(python).toContain('repos = _ask("https://api.github.com/users/" + quote(username) + "/repos", sort="updated", per_page=10)');
    expect(python).toContain("from urllib.error import HTTPError");
    expect(python).toContain(`lines = [f"{repo['name']} | {repo['language'] or '-'} | stars: {repo['stargazers_count']} | {repo['description'] or '-'}" for repo in repos]`);
    const java = exportFiles(state, "java")[0]!.content;
    expect(java).toContain('projects(text(request.arguments().get("username")))');
    expect(java).toContain("static String projects(String username) {");
    expect(java).toContain("static String number(String json, String name) {");
    expect(java).toContain('"/repos?sort=updated&per_page=10"');
    expect(exportFiles(state, "python").find((file) => file.path === "README.md")!.content).toContain("GitHub's public API");
  });

  // CI compiles these. It does not run them, because they would call GitHub.
  it.runIf(Boolean(process.env.EXPORT_OUT))("writes the GitHub sample projects to disk", () => {
    const state = { ...freshCourse(), fields: ["language", "stars", "description", "link"] as const, extraTools: [weatherTool(["list_repos"])] };
    for (const language of ["python", "java"] as const) {
      for (const file of exportFiles({ ...state, fields: [...state.fields] }, language, "server")) {
        const target = join(process.env.EXPORT_OUT!, `${language}-github`, file.path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file.content);
      }
    }
  });
});

import { readdirSync } from "node:fs";

describe("source files", () => {
  // On Windows and macOS, "./course/Gallery" can open gallery.ts instead of Gallery.tsx.
  it("have no two names in a folder that differ only by case or extension", () => {
    const clashes: string[] = [];
    const walk = (dir: string) => {
      const seen = new Map<string, string>();
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(dir, entry.name));
        const key = entry.name.toLowerCase().replace(/\.(tsx?|jsx?)$/, "");
        const other = seen.get(key);
        if (other) clashes.push(`${join(dir, other)} and ${entry.name}`);
        seen.set(key, entry.name);
      }
    };
    walk(join(__dirname, "../src"));
    expect(clashes).toEqual([]);
  });
});
