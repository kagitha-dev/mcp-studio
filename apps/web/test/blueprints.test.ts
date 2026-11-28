import { buildRequest, createServer, parseProject, type Adapters, type SqlAdapter } from "@mcp-studio/core";
import initSqlJs from "sql.js";
import { beforeAll, describe, expect, it } from "vitest";
import { BLUEPRINTS, blueprint, blueprintProject } from "../src/lib/blueprints";
import { lintTool } from "../src/lib/lint";
import { virtualFolder } from "../src/runtime/files";
import { shopSeedSql } from "../src/runtime/shopData";

let sql: SqlAdapter;

beforeAll(async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.exec(shopSeedSql());
  sql = {
    async query(text, params, options) {
      if (options?.readOnly) db.exec("SAVEPOINT ro");
      try {
        const st = db.prepare(text);
        st.bind(params as never);
        const rows: Record<string, unknown>[] = [];
        while (st.step()) rows.push(st.getAsObject());
        st.free();
        return { rows, changes: db.getRowsModified() };
      } finally {
        if (options?.readOnly) db.exec("ROLLBACK TO ro; RELEASE ro;");
      }
    },
  };
});

const fakeGithub = (async (url: string) => {
  if (url.includes("/search/repositories")) {
    return new Response(JSON.stringify({ items: [{ full_name: "acme/mcp-server", description: "x", stargazers_count: 42, html_url: "h", extra: 1 }] }));
  }
  if (url.includes("/issues")) return new Response(JSON.stringify([{ number: 1, title: "Bug", state: "open", user: { login: "a" }, html_url: "h" }]));
  return new Response("{}", { status: 404, statusText: "Not Found" });
}) as unknown as typeof fetch;

async function runScript(id: (typeof BLUEPRINTS)[number]["id"], message: string, adapters: Adapters) {
  const server = createServer(blueprintProject(id), { adapters });
  const script = blueprint(id).plan(message);
  const results = [];
  for (const step of script.steps) {
    const response = (await server.handle(buildRequest("tools/call", step.call, { id: 1 }))) as any;
    expect(response.error, `${step.call.name} protocol error`).toBeUndefined();
    results.push(response.result);
    if (response.result.isError) break;
  }
  return { steps: script.steps, answer: script.answer(results), results };
}

describe("blueprints", () => {
  it("are all valid projects whose tools read clearly", () => {
    for (const bp of BLUEPRINTS) {
      expect(parseProject(bp.project).ok, bp.id).toBe(true);
      for (const tool of blueprintProject(bp.id).tools) {
        expect(lintTool(tool).level, `${bp.id}/${tool.name}`).not.toBe("poor");
      }
    }
  });

  it("walkthrough helper tools are valid once finished (or deliberately broken)", () => {
    const db = blueprint("database");
    const extend = db.tasks.find((t) => t.id === "extend")!.helper!.tool!;
    const base = blueprintProject("database");
    // As delivered, top_customers is missing its limit input: the project reports it.
    expect(parseProject({ ...base, tools: [...base.tools, extend] }).ok).toBe(false);
    const finished = { ...extend, inputs: [{ name: "limit", type: "integer" as const, required: true }] };
    expect(parseProject({ ...base, tools: [...base.tools, finished] }).ok).toBe(true);
    const risky = db.tasks.find((t) => t.id === "fix")!.helper!.tool!;
    expect(lintTool(risky).level).toBe("poor");
  });

  it("database: answers who spent the most, through describe_table then run_query", async () => {
    const { steps, answer } = await runScript("database", "Which customer spent the most?", { sql });
    expect(steps.map((s) => s.call.name)).toEqual(["describe_table", "describe_table", "run_query"]);
    expect(answer).toMatch(/^Asha Rao spent the most: \d+/);
  });

  it("database: every suggestion works", async () => {
    for (const s of blueprint("database").suggestions) {
      const { answer } = await runScript("database", s, { sql });
      expect(answer, s).not.toMatch(/problem|rejected/);
    }
  });

  it("database: run_query stays read-only", async () => {
    const server = createServer(blueprintProject("database"), { adapters: { sql } });
    const del = (await server.handle(buildRequest("tools/call", { name: "run_query", arguments: { sql: "DELETE FROM orders" } }, { id: 1 }))) as any;
    expect(del.result.isError).toBe(true);
    const count = (await server.handle(buildRequest("tools/call", { name: "run_query", arguments: { sql: "SELECT COUNT(*) AS n FROM orders" } }, { id: 2 }))) as any;
    expect(count.result.structuredContent.rows[0].n).toBe(20);
  });

  it("files: README, search and listing", async () => {
    const files = virtualFolder();
    expect((await runScript("files", "What's in the README?", { files })).answer).toContain("sample");
    expect((await runScript("files", "Which notes mention pricing?", { files })).answer).toContain("notes/2026-11-18-planning.md");
    expect((await runScript("files", "What's in the notes folder?", { files })).answer).toContain("2026-11-25-retro.md");
  });

  it("files: path escapes are refused", async () => {
    const server = createServer(blueprintProject("files"), { adapters: { files: virtualFolder() } });
    const r = (await server.handle(buildRequest("tools/call", { name: "read_file", arguments: { path: "../secrets.txt" } }, { id: 1 }))) as any;
    expect(r.result.isError).toBe(true);
  });

  it("github: shaped search and issues; create_issue needs a token", async () => {
    const search = await runScript("github", "Find popular MCP server repositories", { fetch: fakeGithub });
    expect(search.answer).toContain("acme/mcp-server (★ 42)");
    expect(JSON.parse(search.results[0].content[0].text)[0]).not.toHaveProperty("extra");
    const issues = await runScript("github", "Show open issues in modelcontextprotocol/modelcontextprotocol", { fetch: fakeGithub });
    expect(issues.answer).toContain("#1 Bug");
    const create = await runScript("github", "File an issue in me/repo", { fetch: fakeGithub });
    expect(create.answer).toContain("GITHUB_TOKEN");
  });

  it("hello: greets", async () => {
    expect((await runScript("hello", "Say hello to Asha", {})).answer).toBe("Hello, Asha! (friendly)");
  });
});
