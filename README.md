# MCP Studio

**Learn MCP by building it.** A free, open-source course where someone with no MCP background builds each piece of the [Model Context Protocol](https://modelcontextprotocol.io) in the browser: a server, then a client, then a host. One small step per screen, no setup.

Live at **[mcp.kagitha.com](https://mcp.kagitha.com/)**. A [kagitha.com](https://kagitha.com) project.

MCP Studio teaches the current spec, **2026-07-28**: stateless requests with per-request `_meta`, `server/discover`, `Mcp-Method` / `Mcp-Name` headers and `resultType`. There is no `initialize` handshake and no session.

## The course

| Chapter | What the learner does |
| --- | --- |
| 1. Build a server | Names a server, adds a tool, its inputs and its reply, then runs it. Downloads it as Python or Java. |
| 2. Build a client | Sends `server/discover`, `tools/list` and `tools/call` to their own server, learns to read a message, and sees an error. Downloads the client as Python or Java. |
| 3. Build a host | Connects the server, plays the model (choose a tool, fill its inputs, write the reply), then watches the whole trip. |

Every message in the course is a real 2026-07-28 request to a real server running in a Web Worker in the tab. There is no AI model and no backend, so it costs nothing to run.

The downloads use the official SDKs (Python `mcp`, Java `io.modelcontextprotocol.sdk:mcp`). CI generates the projects, installs the pinned SDK versions, starts the servers and runs the clients against them.

## Run it locally

```
npm install
npm run dev -w @mcp-studio/web
```

Then open http://localhost:5173/. `npm test` and `npm run typecheck` run the checks.

## Repository layout

```
apps/
  web/        The course: React + Vite, the learner's server runs in a Web Worker
              src/course/ is the course; the first studio UI is still at #/studio, unlinked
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
