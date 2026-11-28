import { describe, expect, it } from "vitest";
import { buildRequest, createServer, parseProject, shapeValue, type Adapters } from "../src/index.js";

async function call(project: unknown, name: string, args: Record<string, unknown>, adapters: Adapters = {}) {
  const server = createServer(project, { adapters });
  const response = (await server.handle(buildRequest("tools/call", { name, arguments: args }, { id: 1 }))) as any;
  return response.result;
}

const runQuery = {
  formatVersion: 1,
  server: { name: "db" },
  tools: [
    {
      name: "run_query",
      description: "Run a read-only SQL query",
      inputs: [{ name: "sql", type: "string", required: true }],
      action: { type: "sql", queryFrom: "sql" },
    },
    {
      name: "run_any_sql",
      description: "Run any SQL",
      inputs: [{ name: "sql", type: "string", required: true }],
      action: { type: "sql", queryFrom: "sql", allowWrites: true },
    },
  ],
};

describe("sql queryFrom", () => {
  it("runs a query taken from an input, read-only", async () => {
    const seen: unknown[] = [];
    const sql = { query: async (q: string, p: unknown[], o?: { readOnly: boolean }) => (seen.push({ q, p, o }), { rows: [{ n: 1 }] }) };
    const result = await call(runQuery, "run_query", { sql: "SELECT 1 AS n" }, { sql });
    expect(result.structuredContent).toEqual({ rows: [{ n: 1 }] });
    expect(seen).toEqual([{ q: "SELECT 1 AS n", p: [], o: { readOnly: true } }]);
  });

  it("refuses writes through the read-only tool but not the write tool", async () => {
    const sql = { query: async () => ({ rows: [], changes: 3 }) };
    expect((await call(runQuery, "run_query", { sql: "DELETE FROM orders" }, { sql })).isError).toBe(true);
    const write = await call(runQuery, "run_any_sql", { sql: "DELETE FROM orders" }, { sql });
    expect(write.isError).toBeUndefined();
    expect(write.content[0].text).toBe("3 rows changed.");
  });

  it("turns database errors into tool errors", async () => {
    const sql = { query: async () => Promise.reject(new Error("no such table: nope")) };
    const result = await call(runQuery, "run_query", { sql: "SELECT * FROM nope" }, { sql });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("no such table");
  });

  it("validates queryFrom against inputs", () => {
    const bad = parseProject({
      formatVersion: 1,
      server: { name: "x" },
      tools: [{ name: "q", description: "q", action: { type: "sql", queryFrom: "missing" } }],
    });
    expect(bad.ok).toBe(false);
  });
});

describe("http shape and secrets", () => {
  const github = {
    formatVersion: 1,
    server: { name: "gh" },
    tools: [
      {
        name: "search_repos",
        description: "Search repositories",
        inputs: [{ name: "query", type: "string", required: true }],
        action: {
          type: "http",
          url: "https://api.github.com/search/repositories?q={{query | url}}",
          shape: { path: "items", fields: ["full_name", "owner.login"], limit: 1 },
        },
      },
      {
        name: "create_issue",
        description: "Create an issue",
        inputs: [{ name: "title", type: "string", required: true }],
        action: {
          type: "http",
          method: "POST",
          url: "https://api.github.com/repos/o/r/issues",
          headers: { Authorization: "Bearer {{secrets.GITHUB_TOKEN}}" },
          body: { title: "{{title}}" },
        },
      },
    ],
  };

  it("shapes the reply before the model sees it", async () => {
    const fetch = (async () =>
      new Response(JSON.stringify({ items: [{ full_name: "a/b", owner: { login: "a" }, huge: "x".repeat(100) }, { full_name: "c/d" }] }))) as unknown as typeof globalThis.fetch;
    const result = await call(github, "search_repos", { query: "mcp" }, { fetch });
    expect(JSON.parse(result.content[0].text)).toEqual([{ full_name: "a/b", login: "a" }]);
  });

  it("requires the secret, and sends it only as a header", async () => {
    const calls: RequestInit[] = [];
    const fetch = (async (_url: string, init: RequestInit) => (calls.push(init), new Response(JSON.stringify({ number: 7 }), { status: 201 }))) as unknown as typeof globalThis.fetch;
    const missing = await call(github, "create_issue", { title: "Bug" }, { fetch });
    expect(missing.isError).toBe(true);
    expect(missing.content[0].text).toContain("GITHUB_TOKEN");
    expect(calls).toHaveLength(0);

    await call(github, "create_issue", { title: "Bug" }, { fetch, secrets: { GITHUB_TOKEN: "t0ken" } });
    expect((calls[0]!.headers as Record<string, string>).Authorization).toBe("Bearer t0ken");
    expect(String(calls[0]!.body)).not.toContain("t0ken");
  });

  it("rejects secrets outside headers", () => {
    const leaky = parseProject({
      formatVersion: 1,
      server: { name: "x" },
      tools: [{ name: "t", description: "t", action: { type: "http", url: "https://x.dev/?key={{secrets.KEY}}" } }],
    });
    expect(leaky.ok).toBe(false);
  });

  it("shapeValue handles single objects and collisions", () => {
    expect(shapeValue({ a: { id: 1 }, id: 2 }, { fields: ["id", "a.id"] })).toEqual({ id: 2, "a.id": 1 });
  });
});
