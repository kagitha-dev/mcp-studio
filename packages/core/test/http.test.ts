import { describe, expect, it } from "vitest";
import hello from "../examples/hello-world.json" with { type: "json" };
import {
  buildHeaders,
  buildRequest,
  createServer,
  decodeHeaderValue,
  encodeHeaderValue,
  ErrorCode,
  handleHttpRequest,
} from "../src/index.js";

const server = createServer(hello);

function post(request: ReturnType<typeof buildRequest>, headerOverrides: Record<string, string | undefined> = {}) {
  const headers: Record<string, string> = { ...buildHeaders(request) };
  for (const [key, value] of Object.entries(headerOverrides)) {
    if (value === undefined) delete headers[key];
    else headers[key] = value;
  }
  return handleHttpRequest(server, { method: "POST", headers, body: JSON.stringify(request) });
}

describe("Streamable HTTP", () => {
  it("serves a well-formed tools/call", async () => {
    const request = buildRequest("tools/call", { name: "greet", arguments: { name: "Pune" } }, { id: 1 });
    expect(buildHeaders(request)).toMatchObject({
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/call",
      "Mcp-Name": "greet",
    });
    const response = await post(request);
    expect(response.status).toBe(200);
    expect(response.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(response.body).result.content[0].text).toBe("Hello, Pune! (friendly)");
  });

  it("rejects a missing Mcp-Name with 400 HeaderMismatch", async () => {
    const response = await post(buildRequest("tools/call", { name: "greet", arguments: { name: "x" } }, { id: 3 }), {
      "Mcp-Name": undefined,
    });
    expect(response.status).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.id).toBe(3);
    expect(body.error.code).toBe(ErrorCode.HeaderMismatch);
  });

  it("rejects headers that disagree with the body", async () => {
    const request = buildRequest("tools/call", { name: "greet", arguments: { name: "x" } }, { id: 4 });
    for (const override of [{ "Mcp-Name": "other" }, { "Mcp-Method": "tools/list" }, { "MCP-Protocol-Version": "2025-11-25" }]) {
      const response = await post(request, override);
      expect(response.status).toBe(400);
      expect(JSON.parse(response.body).error.code).toBe(-32020);
    }
  });

  it("requires MCP-Protocol-Version", async () => {
    const response = await post(buildRequest("tools/list", {}, { id: 5 }), { "MCP-Protocol-Version": undefined });
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe(-32020);
  });

  it("returns 400 with UnsupportedProtocolVersion when header and body agree on an unknown version", async () => {
    const response = await post(buildRequest("tools/list", {}, { id: 6, protocolVersion: "2099-01-01" }));
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe(-32022);
  });

  it("maps unknown methods to 404", async () => {
    const response = await post(buildRequest("tools/explode", {}, { id: 8 }));
    expect(response.status).toBe(404);
    expect(JSON.parse(response.body).error.code).toBe(-32601);
  });

  it("refuses GET and DELETE with 405", async () => {
    for (const method of ["GET", "DELETE"]) {
      const response = await handleHttpRequest(server, { method, headers: {}, body: "" });
      expect(response.status).toBe(405);
    }
  });

  it("answers notifications with 202 and no body", async () => {
    const response = await handleHttpRequest(server, {
      method: "POST",
      headers: {},
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled" }),
    });
    expect(response).toEqual({ status: 202, headers: {}, body: "" });
  });

  it("returns a parse error for bad JSON", async () => {
    const response = await handleHttpRequest(server, { method: "POST", headers: {}, body: "{" });
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe(-32700);
  });

  it("enforces the origin policy", async () => {
    const request = buildRequest("tools/list", {}, { id: 9 });
    const response = await handleHttpRequest(
      server,
      { method: "POST", headers: { ...buildHeaders(request), Origin: "https://evil.example" }, body: JSON.stringify(request) },
      { allowOrigin: (o) => o === "https://studio.kagitha.com" },
    );
    expect(response.status).toBe(403);
  });
});

describe("header value encoding", () => {
  it("matches the spec examples", () => {
    expect(encodeHeaderValue("us-west1")).toBe("us-west1");
    expect(encodeHeaderValue("Hello, 世界")).toBe("=?base64?SGVsbG8sIOS4lueVjA==?=");
    expect(encodeHeaderValue(" padded ")).toBe("=?base64?IHBhZGRlZCA=?=");
    expect(encodeHeaderValue("line1\nline2")).toBe("=?base64?bGluZTEKbGluZTI=?=");
    expect(encodeHeaderValue("=?base64?literal?=")).toBe("=?base64?PT9iYXNlNjQ/bGl0ZXJhbD89?=");
  });

  it("round-trips and accepts encoded Mcp-Name", async () => {
    expect(decodeHeaderValue(encodeHeaderValue("Hello, 世界"))).toBe("Hello, 世界");
    const named = createServer({
      formatVersion: 1,
      server: { name: "unicode" },
      resources: [{ uri: "studio://notes/café", name: "cafe", text: "menu" }],
    });
    const request = buildRequest("resources/read", { uri: "studio://notes/café" }, { id: 1 });
    expect(buildHeaders(request)["Mcp-Name"]).toMatch(/^=\?base64\?/);
    const response = await handleHttpRequest(named, { method: "POST", headers: buildHeaders(request), body: JSON.stringify(request) });
    expect(response.status).toBe(200);
  });
});
