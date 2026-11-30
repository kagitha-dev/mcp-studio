# Project file format (v1)

Everything a learner builds is saved as one JSON document. The browser runtime, the hosted "Go live" endpoint, the code generators and the local runner all read it. The schema lives in [`packages/core/src/project.ts`](../packages/core/src/project.ts); a complete example is [`packages/core/examples/hello-world.json`](../packages/core/examples/hello-world.json).

## Top level

| Field | Type | Notes |
| --- | --- | --- |
| `formatVersion` | `1` | Required |
| `server` | object | `name` (header-safe: letters, digits, `_ - .`), `version` (default `0.1.0`), `title`, `description`, `instructions` (returned by `server/discover`) |
| `tools` | array | See below. Order is preserved in `tools/list` (deterministic, as the spec recommends) |
| `resources` | array | Static text resources: `uri`, `name`, `title`, `description`, `mimeType` (default `text/plain`), `text` |
| `prompts` | array | `name`, `description`, `arguments[]` (`name`, `required`), `messages[]` (`role`, `text` template) |
| `cache` | object | `ttlMs` (default 60000) and `scope` (`public` / `private`), sent as `ttlMs` / `cacheScope` |

## Tools

The four parts a learner fills in:

1. **`name`** – what the model calls.
2. **`description`** – what the model reads to decide. Required.
3. **`inputs`** – `{ name, type, description, required, choices, default, minimum, maximum }`. `type` is `string`, `number`, `integer`, `boolean` or `choice` (becomes a string `enum`). Inputs become the tool's `inputSchema` with `additionalProperties: false`.
4. **`action`** – what happens when called (below).

Optional: `title`, `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`; sensible defaults are derived from the action), `outputSchema` (turns on `structuredContent` and validates it), and `errorCases`.

### Actions

| `type` | Fields | Runs where |
| --- | --- | --- |
| `template` | `text`, `structured?` | Everywhere |
| `http` | `method`, `url`, `headers?`, `body?`, `lookup?` (a first GET whose answer the main request reads as `{{lookup.field}}`), `text?`, `each?`, `empty?`, `structured?`, `shape?` | Browser; hosted only for allowlisted hosts |
| `sql` | `query` with `?` placeholders, `params` (input names, in order), or `queryFrom` (an input holding the whole query); `allowWrites` (default false) | Browser (SQLite WASM), local runner |
| `file` | `operation` (`read` / `list` / `search`), `path`, `query?` | Browser (virtual or granted folder), local runner |
| `script` | `code` (function body receiving `input`) | Browser sandbox, local runner |

### HTTP response shaping

`shape` trims an API reply before anything else sees it, so the model gets only what it needs: `path` picks part of the JSON (`"items"`), `fields` keeps named fields of each item (dotted paths allowed; the key is the last segment, so `user.login` becomes `login`), `limit` caps a list. `{{response}}` and the default text then refer to the shaped value.

### HTTP list replies

When the (shaped) reply is a list, `each` is a template rendered once per item as `{{item.field}}`, one line each, so the model reads lines and not raw JSON. `text` can place the lines with `{{list}}` and their number with `{{count}}`; without `text` the lines are the reply. An empty list replies with `empty`.

```json
{ "type": "http", "url": "https://api.github.com/users/{{username | url}}/repos", "each": "{{item.name}} | {{item.language | dash}}", "text": "{{count}} projects by {{username}}:\n{{list}}", "empty": "{{username}} has no public projects." }
```

### Secrets

`{{secrets.NAME}}` is available in HTTP **headers only**, for example `"Authorization": "Bearer {{secrets.GITHUB_TOKEN}}"`. Values come from the runtime (the studio keeps them in the browser tab), never from the project file. A project that references a secret in a URL, body or text is invalid, and a call whose secret is missing returns a tool error without sending anything.

### SQL safety

Without `allowWrites`, a query must be a single `SELECT` (or `WITH` / `EXPLAIN`), and runtimes run it inside a transaction that is always rolled back. Inputs are bound to `?` placeholders, never pasted into the SQL.

### Templates

`{{ path | filter }}`. Inputs are available by name (`{{city}}`) and as `{{input.city}}`; HTTP actions also get `{{response...}}` and `{{status}}`. Filters: `url`, `json`, `upper`, `lower`, `trim`, `dash` (shows `-` when the value is missing). In `structured` and HTTP `body`, a string that is exactly one token keeps the value's type (`"{{response.tempC}}"` stays a number).

There is no code execution in templates.

### Error cases

```json
{ "when": { "input": "city", "op": "matches", "value": "^\\s*$" }, "message": "Which city?" }
```

`op` is `missing`, `equals` or `matches` (regular expression). A match returns a tool-level error (`isError: true`), which the model reads; protocol-level errors are reserved for malformed requests, unknown tools and the like.
