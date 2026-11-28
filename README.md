# MCP Studio

**Learn MCP by building one.** A free, open-source studio where a developer with no MCP background builds a working [Model Context Protocol](https://modelcontextprotocol.io) server in the browser, and understands the protocol by the time it runs.

MCP Studio teaches the current spec, **2026-07-28**: stateless requests with per-request `_meta`, `server/discover`, `Mcp-Method` / `Mcp-Name` headers, `resultType`, and cache hints. There is no `initialize` handshake and no session.

A [kagitha.com](https://kagitha.com) lab.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Project file format and interpreter (`packages/core`) | ✅ Done |
| 2 | Studio web app (`apps/web`): landing, stage, journey steps 1-4, tester, inspector | ✅ Done |
| 3 | Palette: Hello world, Database (SQLite WASM), File server, GitHub, with walkthroughs | ✅ Done |
| 4 | "Go live" endpoint on Vercel, with limits | Next |
| 5 | Export to Python and Java, local runner | Planned |
| 6 | GitHub sign-in, publish, gallery | Planned |
| 7 | Spring Boot export | Planned |

## Repository layout

```
apps/
  web/        The studio: React + Vite, the learner's server runs in a Web Worker
packages/
  core/       Project file schema + 2026-07-28 interpreter, shared by browser and hosted runtime
docs/
  project-format.md   The project file, field by field
```

## The core package

One declarative JSON project file describes a whole server. `@mcp-studio/core` validates it and serves it as a stateless MCP server:

```ts
import { createServer, buildRequest, handleHttpRequest } from "@mcp-studio/core";

const server = createServer(projectJson, {
  adapters: {
    allowUrl: (url) => url.host === "api.github.com", // policy for HTTP actions
    // sql, files, script: supplied by the host (browser worker, local runner)
  },
});

// Direct JSON-RPC
await server.handle(buildRequest("tools/call", { name: "greet", arguments: { name: "Pune" } }));

// Streamable HTTP (validates MCP-Protocol-Version, Mcp-Method, Mcp-Name)
await handleHttpRequest(server, { method: "POST", headers, body });
```

What it implements:

- `server/discover`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `resources/templates/list`, `prompts/list`, `prompts/get`
- Per-request `_meta` validation (`-32602` when missing), `UnsupportedProtocolVersion` (`-32022`) with the supported list
- `resultType: "complete"` and `io.modelcontextprotocol/serverInfo` on every result; `ttlMs` and `cacheScope` on cacheable results
- Streamable HTTP header checks with `HeaderMismatch` (`-32020`), Base64 sentinel decoding, 405 for GET/DELETE, 202 for notifications, 404 for unknown methods
- Input validation (JSON Schema 2020-12) returned as tool errors the model can read; output-schema checks on structured content
- Actions: **template**, **HTTP** (URL policy, timeout, size cap), **SQL** (bound parameters, read-only by default), **file** (path-escape protection), **script** (host sandbox)

## The studio (`apps/web`)

- **Landing** asks where you're starting from: new to MCP (full guidance), know the theory (starts at step 3, coach collapsed), or built on the old spec (a "what changed" lens comparing the handshake-and-session model with today's self-contained requests).
- **The stage** is always on screen: Host ↔ Client ↔ your server, with each message animated across it and a wire log underneath. Click any row to open it in the inspector.
- **Journey steps 1-4:** use a tool through a scripted AI app; be the model and choose from names and descriptions only; build a first tool with a live definition and a description linter; write the response (text, structured output with an inferred `outputSchema`, error cases) and try it.
- **Tester:** a form generated from each tool's input schema; every run is a real `tools/call`.
- **Inspector:** a timeline of every message with its three layers (HTTP headers, per-request `_meta`, JSON-RPC body), a plain-English note, likely cause and fix for errors, and a break-it round that sends deliberately wrong requests.
- **Palette (step 5):** four annotated blueprints, each with a run → watch → extend → fix walkthrough and a scripted chat connected to your server:
  - *Hello world*: tools vs resources vs prompts.
  - *Database*: a sample shop in SQLite (WebAssembly) with `list_tables`, `describe_table`, read-only `run_query`, the schema as a resource; extend with `top_customers`, then fix a "run any SQL" tool that can delete.
  - *File server*: sample files or a real folder you grant (read-only); path-escape break-it.
  - *GitHub*: `search_repos`, `list_issues`, `create_issue` on the public API, with replies shaped for the model and your own token kept in the tab, sent as a header only.
- **Coach:** after each action: what you did, what crossed the wire, and why.

Everything runs in the browser. The learner's server runs in a Web Worker; JavaScript actions run in a separate sandboxed worker with a 3 s limit. Projects are saved in browser storage and can be downloaded as a project file.

Deploys to Vercel as a static site (`vercel.json` at the repo root).

## Development

```bash
npm install
npm run dev -w @mcp-studio/web   # studio at http://localhost:5173
npm test         # vitest
npm run typecheck
npm run build
```

Requires Node 20+.

## License

[MIT](LICENSE)
