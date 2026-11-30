import { describe, expect, it } from "vitest";
import {
  buildRequest,
  createServer,
  isReadOnlySql,
  parseProject,
  renderString,
  renderValue,
  safeRelativePath,
  type Adapters,
} from "../src/index.js";

async function callTool(project: unknown, name: string, args: Record<string, unknown>, adapters: Adapters = {}) {
  const server = createServer(project, { adapters });
  const response = (await server.handle(buildRequest("tools/call", { name, arguments: args }, { id: 1 }))) as any;
  return response.result;
}

const weatherProject = {
  formatVersion: 1,
  server: { name: "weather" },
  tools: [
    {
      name: "get_weather",
      description: "Current weather for a city",
      inputs: [{ name: "city", type: "string", required: true }],
      action: {
        type: "http",
        url: "https://api.example.com/weather?city={{city | url}}",
        text: "{{response.city}}: {{response.tempC}}°C",
        structured: { tempC: "{{response.tempC}}" },
      },
    },
  ],
};

describe("templates", () => {
  it("interpolates paths and filters", () => {
    expect(renderString("Hi {{ user.name | upper }} from {{city|url}}", { user: { name: "asha" }, city: "New Delhi" })).toBe(
      "Hi ASHA from New%20Delhi",
    );
  });

  it("keeps types for whole-token JSON leaves", () => {
    expect(renderValue({ n: "{{n}}", s: "n={{n}}", list: ["{{flag}}"] }, { n: 3, flag: true })).toEqual({ n: 3, s: "n=3", list: [true] });
  });
});

describe("http action", () => {
  it("calls the API, shapes text and structured output", async () => {
    const seen: string[] = [];
    const fakeFetch = (async (url: string) => {
      seen.push(url);
      return new Response(JSON.stringify({ city: "Pune", tempC: 31 }), { status: 200 });
    }) as unknown as typeof fetch;
    const result = await callTool(weatherProject, "get_weather", { city: "Pune city" }, { fetch: fakeFetch });
    expect(seen).toEqual(["https://api.example.com/weather?city=Pune%20city"]);
    expect(result.content[0].text).toBe("Pune: 31°C");
    expect(result.structuredContent).toEqual({ tempC: 31 });
  });

  it("blocks hosts the runtime does not allow", async () => {
    const result = await callTool(weatherProject, "get_weather", { city: "Pune" }, {
      fetch: (async () => new Response("{}")) as unknown as typeof fetch,
      allowUrl: (url) => url.host === "api.github.com",
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not allowed");
  });

  it("turns HTTP failures into tool errors", async () => {
    const result = await callTool(weatherProject, "get_weather", { city: "Pune" }, {
      fetch: (async () => new Response("nope", { status: 503, statusText: "Service Unavailable" })) as unknown as typeof fetch,
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("503");
  });
});

describe("sql action", () => {
  const shop = {
    formatVersion: 1,
    server: { name: "shop" },
    tools: [
      {
        name: "orders_for",
        description: "Orders for a customer",
        inputs: [{ name: "customer", type: "string", required: true }],
        action: { type: "sql", query: "SELECT * FROM orders WHERE customer = ?", params: ["customer"] },
      },
      {
        name: "sneaky",
        description: "Not really read-only",
        action: { type: "sql", query: "DELETE FROM orders" },
      },
    ],
  };

  it("binds parameters instead of interpolating", async () => {
    const calls: unknown[] = [];
    const result = await callTool(shop, "orders_for", { customer: "x' OR 1=1" }, {
      sql: { query: async (sql, params) => (calls.push({ sql, params }), { rows: [{ id: 1 }] }) },
    });
    expect(calls).toEqual([{ sql: "SELECT * FROM orders WHERE customer = ?", params: ["x' OR 1=1"] }]);
    expect(result.structuredContent).toEqual({ rows: [{ id: 1 }] });
  });

  it("refuses writes on a read-only tool", async () => {
    const result = await callTool(shop, "sneaky", {}, { sql: { query: async () => ({ rows: [] }) } });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("read-only");
  });

  it("recognises read-only SQL", () => {
    expect(isReadOnlySql("SELECT 1")).toBe(true);
    expect(isReadOnlySql("with t as (select 1) select * from t;")).toBe(true);
    expect(isReadOnlySql("SELECT 1; DROP TABLE x")).toBe(false);
    expect(isReadOnlySql("UPDATE x SET a = 1")).toBe(false);
  });

  it("validates SQL params against inputs", () => {
    const result = parseProject({
      formatVersion: 1,
      server: { name: "bad" },
      tools: [{ name: "q", description: "q", action: { type: "sql", query: "SELECT ?", params: ["missing"] } }],
    });
    expect(result.ok).toBe(false);
  });
});

describe("file action", () => {
  it("keeps paths inside the shared folder", () => {
    expect(safeRelativePath("./docs//a.md")).toBe("docs/a.md");
    expect(() => safeRelativePath("../etc/passwd")).toThrow();
    expect(() => safeRelativePath("/etc/passwd")).toThrow();
    expect(() => safeRelativePath("C:/Windows")).toThrow();
  });

  it("reports path escapes as tool errors", async () => {
    const project = {
      formatVersion: 1,
      server: { name: "files" },
      tools: [
        {
          name: "read_file",
          description: "Read a file",
          inputs: [{ name: "path", type: "string", required: true }],
          action: { type: "file", operation: "read", path: "{{path}}" },
        },
      ],
    };
    const files = { read: async () => "secret", list: async () => [], search: async () => [] };
    const result = await callTool(project, "read_file", { path: "../../secret" }, { files });
    expect(result.isError).toBe(true);
    expect((await callTool(project, "read_file", { path: "notes.txt" }, { files })).content[0].text).toBe("secret");
  });
});

describe("missing adapters", () => {
  it("explains that the action is unavailable in this runtime", async () => {
    const result = await callTool(
      { formatVersion: 1, server: { name: "s" }, tools: [{ name: "js", description: "js", action: { type: "script", code: "return 1" } }] },
      "js",
      {},
    );
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not available in this runtime");
  });
});

describe("project validation", () => {
  it("reports readable issues", () => {
    const result = parseProject({ formatVersion: 1, server: { name: "has space" }, tools: [{ name: "t", action: { type: "template", text: "" } }] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((i) => i.path)).toEqual(expect.arrayContaining(["server.name", "tools.0.description"]));
    }
  });

  it("rejects duplicate tool names", () => {
    const tool = { name: "t", description: "d", action: { type: "template", text: "x" } };
    expect(parseProject({ formatVersion: 1, server: { name: "s" }, tools: [tool, tool] }).ok).toBe(false);
  });
});

describe("http list replies", () => {
  const project = {
    formatVersion: 1,
    server: { name: "repos" },
    tools: [
      {
        name: "list_repos",
        description: "Lists the public projects of a GitHub user",
        inputs: [{ name: "username", type: "string", required: true }],
        action: {
          type: "http",
          url: "https://api.example.com/users/{{username | url}}/repos",
          shape: { fields: ["name", "language"], limit: 2 },
          each: "{{item.name}} | {{item.language | dash}}",
          text: "{{count}} projects by {{username}}:\n{{list}}",
          empty: "{{username}} has no public projects.",
        },
      },
    ],
  };
  const answering = (body: unknown): Adapters => ({ fetch: (async () => new Response(JSON.stringify(body))) as typeof fetch });

  it("writes one line per item, with a dash where a value is missing", async () => {
    const result = await callTool(project, "list_repos", { username: "asha" }, answering([{ name: "one", language: "Java", size: 3 }, { name: "two", language: null }, { name: "three" }]));
    expect(result.content[0].text).toBe("2 projects by asha:\none | Java\ntwo | -");
  });

  it("says so when the list is empty", async () => {
    const result = await callTool(project, "list_repos", { username: "asha" }, answering([]));
    expect(result.content[0].text).toBe("asha has no public projects.");
  });

  it("keeps secrets out of the lines", () => {
    const withSecret = structuredClone(project);
    withSecret.tools[0]!.action.each = "{{secrets.TOKEN}}";
    expect(parseProject(withSecret).ok).toBe(false);
  });
});
