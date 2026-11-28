# MCP Studio

**Learn MCP by building one.** A free, open-source studio where a developer with no MCP background builds a working [Model Context Protocol](https://modelcontextprotocol.io) server in the browser, and understands the protocol by the time it runs.

MCP Studio teaches the current spec, **2026-07-28**: stateless requests with per-request `_meta`, `server/discover`, `Mcp-Method` / `Mcp-Name` headers, `resultType`, and cache hints. There is no `initialize` handshake and no session.

A [kagitha.com](https://kagitha.com) lab.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Project file format and interpreter (`packages/core`) | ✅ Done |
| 2 | Studio web app: the stage, journey steps 1-4, inspector | Next |
| 3 | Palette: hello world, database (SQLite WASM), file server, GitHub | Planned |
| 4 | "Go live" endpoint on Vercel, with limits | Planned |
| 5 | Export to Python and Java, local runner | Planned |
| 6 | GitHub sign-in, publish, gallery | Planned |
| 7 | Spring Boot export | Planned |

## Repository layout

```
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

## Development

```bash
npm install
npm test         # vitest
npm run typecheck
npm run build
```

Requires Node 20+.

## License

[MIT](LICENSE)
