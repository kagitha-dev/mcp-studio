/**
 * The MCP Studio project file.
 *
 * One declarative JSON document describes a whole MCP server. The browser
 * runtime, the hosted "Go live" function, the code generators and the local
 * runner all read this same file.
 */
import { z } from "zod";

export const PROJECT_FORMAT_VERSION = 1 as const;

/** Tool and prompt names: 1-128 chars of letters, digits, `_`, `-`, `.` (header safe). */
const nameSchema = z
  .string()
  .min(1, "Name is required")
  .max(128, "Names must be 128 characters or fewer")
  .regex(/^[A-Za-z0-9_.-]+$/, "Use only letters, digits, underscore, hyphen and dot");

const inputNameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Input names must be identifiers (letters, digits, underscore)");

export const inputSchema = z
  .object({
    name: inputNameSchema,
    type: z.enum(["string", "number", "integer", "boolean", "choice"]),
    description: z.string().optional(),
    required: z.boolean().default(false),
    /** Allowed values when `type` is `choice`. */
    choices: z.array(z.string()).optional(),
    default: z.union([z.string(), z.number(), z.boolean()]).optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
  })
  .superRefine((input, ctx) => {
    if (input.type === "choice" && (!input.choices || input.choices.length === 0)) {
      ctx.addIssue({ code: "custom", message: "A choice input needs at least one choice", path: ["choices"] });
    }
  });
export type ToolInput = z.infer<typeof inputSchema>;

/** Returns text (and optionally structured data) built from the inputs. */
export const templateActionSchema = z.object({
  type: z.literal("template"),
  /** Text for the model. `{{input}}` placeholders, with optional filters: `{{city | upper}}`. */
  text: z.string(),
  /** Optional structured output. String leaves that are exactly `{{x}}` keep x's type. */
  structured: z.unknown().optional(),
});

/** Calls a web API and shapes the reply. */
export const httpActionSchema = z.object({
  type: z.literal("http"),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
  /** URL template, e.g. `https://api.example.com/weather?city={{city | url}}`. */
  url: z.string().min(1),
  headers: z.record(z.string(), z.string()).optional(),
  /** Body template for non-GET requests. Objects are sent as JSON. */
  body: z.unknown().optional(),
  /**
   * A first GET request whose JSON answer the main request can use as
   * `{{lookup.field}}`: for example, find a city's coordinates, then ask for
   * the weather there. `path` picks a part of the answer (e.g. `results.0`).
   * When that part is missing, the tool replies with `notFound` and makes no
   * second request.
   */
  lookup: z
    .object({
      url: z.string().min(1),
      path: z.string().optional(),
      notFound: z.string().optional(),
    })
    .optional(),
  /** Text for the model; `{{response.path}}` reads the parsed reply. Defaults to the raw reply. */
  text: z.string().optional(),
  /** Structured output template; may reference `{{response}}`. */
  structured: z.unknown().optional(),
  /**
   * For a reply that is a list: a template rendered once per item, as
   * `{{item.field}}`, one line each. `text` can then place the lines with
   * `{{list}}` and their number with `{{count}}`; without `text`, the lines
   * are the reply. An empty list replies with `empty`.
   */
  each: z.string().optional(),
  empty: z.string().optional(),
  /**
   * Trims the reply before templating, so the model gets only what it needs:
   * `path` picks a part of the JSON (e.g. `items`), `fields` keeps named
   * fields of each item (dotted paths allowed; the key is the last segment),
   * `limit` caps list length.
   */
  shape: z
    .object({
      path: z.string().optional(),
      fields: z.array(z.string().min(1)).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

/** Runs a parameterised SQL query through a host-provided database adapter. */
export const sqlActionSchema = z.object({
  type: z.literal("sql"),
  /** Query with `?` placeholders. Never interpolate inputs into the SQL text. */
  query: z.string().default(""),
  /**
   * Take the whole query from this input instead (for a "run any query" tool).
   * Still read-only unless `allowWrites` is set.
   */
  queryFrom: z.string().optional(),
  /** Input names bound, in order, to the `?` placeholders. */
  params: z.array(z.string()).default([]),
  /** Allow statements other than SELECT. Off by default (read-only). */
  allowWrites: z.boolean().default(false),
});

/** Reads from a folder through a host-provided file adapter. */
export const fileActionSchema = z.object({
  type: z.literal("file"),
  operation: z.enum(["read", "list", "search"]),
  /** Path template relative to the granted folder, e.g. `{{path}}`. */
  path: z.string().default(""),
  /** Search text template, for `search`. */
  query: z.string().optional(),
});

/** A short JavaScript function body run by a host-provided sandbox. */
export const scriptActionSchema = z.object({
  type: z.literal("script"),
  /** Function body; receives `input` and returns a string or a JSON value. */
  code: z.string().min(1),
});

export const actionSchema = z.discriminatedUnion("type", [
  templateActionSchema,
  httpActionSchema,
  sqlActionSchema,
  fileActionSchema,
  scriptActionSchema,
]);
export type Action = z.infer<typeof actionSchema>;
export type ActionType = Action["type"];

/** A tool-level error case: when the condition holds, the call returns `isError: true`. */
export const errorCaseSchema = z.object({
  when: z.object({
    input: z.string(),
    op: z.enum(["missing", "equals", "matches"]),
    value: z.string().optional(),
  }),
  message: z.string().min(1),
});
export type ErrorCase = z.infer<typeof errorCaseSchema>;

export const annotationsSchema = z.object({
  title: z.string().optional(),
  readOnlyHint: z.boolean().optional(),
  destructiveHint: z.boolean().optional(),
  idempotentHint: z.boolean().optional(),
  openWorldHint: z.boolean().optional(),
});

export const toolSchema = z.object({
  name: nameSchema,
  title: z.string().optional(),
  description: z.string().min(1, "A description tells the model when to use this tool"),
  inputs: z.array(inputSchema).default([]),
  /** JSON Schema for structured output. When present, results carry `structuredContent`. */
  outputSchema: z.record(z.string(), z.unknown()).optional(),
  annotations: annotationsSchema.optional(),
  errorCases: z.array(errorCaseSchema).default([]),
  action: actionSchema,
});
export type Tool = z.infer<typeof toolSchema>;

export const resourceSchema = z.object({
  uri: z.string().min(1),
  name: z.string().min(1),
  title: z.string().optional(),
  description: z.string().optional(),
  mimeType: z.string().default("text/plain"),
  text: z.string(),
});
export type Resource = z.infer<typeof resourceSchema>;

export const promptSchema = z.object({
  name: nameSchema,
  title: z.string().optional(),
  description: z.string().optional(),
  arguments: z
    .array(
      z.object({
        name: inputNameSchema,
        description: z.string().optional(),
        required: z.boolean().default(false),
      }),
    )
    .default([]),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        /** Text template; `{{argument}}` placeholders. */
        text: z.string(),
      }),
    )
    .min(1),
});
export type Prompt = z.infer<typeof promptSchema>;

export const cacheSchema = z.object({
  ttlMs: z.number().int().min(0).default(60_000),
  scope: z.enum(["public", "private"]).default("public"),
});

export const projectSchema = z
  .object({
    $schema: z.string().optional(),
    formatVersion: z.literal(PROJECT_FORMAT_VERSION),
    server: z.object({
      name: nameSchema,
      version: z.string().default("0.1.0"),
      title: z.string().optional(),
      description: z.string().optional(),
      /** Guidance for the model on how to use this server; returned by server/discover. */
      instructions: z.string().optional(),
    }),
    tools: z.array(toolSchema).default([]),
    resources: z.array(resourceSchema).default([]),
    prompts: z.array(promptSchema).default([]),
    cache: cacheSchema.default({ ttlMs: 60_000, scope: "public" }),
  })
  .superRefine((project, ctx) => {
    const dupes = (items: { key: string }[], path: string) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.key)) {
          ctx.addIssue({ code: "custom", message: `Duplicate ${path} "${item.key}"`, path: [path, index] });
        }
        seen.add(item.key);
      });
    };
    dupes(project.tools.map((t) => ({ key: t.name })), "tools");
    dupes(project.resources.map((r) => ({ key: r.uri })), "resources");
    dupes(project.prompts.map((p) => ({ key: p.name })), "prompts");
    project.tools.forEach((tool, toolIndex) => {
      dupes(tool.inputs.map((i) => ({ key: i.name })), `tools.${toolIndex}.inputs`);
      if (tool.action.type === "http") {
        const { url, body, text, structured, lookup, each, empty } = tool.action;
        const outside = JSON.stringify([url, body ?? null, text ?? null, structured ?? null, lookup ?? null, each ?? null, empty ?? null]);
        if (/\{\{\s*secrets\./.test(outside)) {
          ctx.addIssue({
            code: "custom",
            message: "Secrets can only be used in HTTP headers, so they never reach a URL, a log or the model",
            path: ["tools", toolIndex, "action"],
          });
        }
      }
      if (tool.action.type === "sql") {
        const { queryFrom, query } = tool.action;
        if (queryFrom !== undefined && !tool.inputs.some((i) => i.name === queryFrom)) {
          ctx.addIssue({
            code: "custom",
            message: `The query comes from input "${queryFrom}", which this tool does not have`,
            path: ["tools", toolIndex, "action", "queryFrom"],
          });
        }
        if (queryFrom === undefined && query.trim() === "") {
          ctx.addIssue({ code: "custom", message: "Write a SQL query", path: ["tools", toolIndex, "action", "query"] });
        }
        for (const param of tool.action.params) {
          if (!tool.inputs.some((i) => i.name === param)) {
            ctx.addIssue({
              code: "custom",
              message: `SQL parameter "${param}" is not one of the tool's inputs`,
              path: ["tools", toolIndex, "action", "params"],
            });
          }
        }
      }
    });
  });

export type Project = z.infer<typeof projectSchema>;
/** The project file as authored (defaults not yet applied). */
export type ProjectInput = z.input<typeof projectSchema>;

export interface ProjectIssue {
  path: string;
  message: string;
}

export type ParseProjectResult =
  | { ok: true; project: Project }
  | { ok: false; issues: ProjectIssue[] };

/** Validates a project file and applies defaults. Never throws. */
export function parseProject(input: unknown): ParseProjectResult {
  const parsed = projectSchema.safeParse(input);
  if (parsed.success) return { ok: true, project: parsed.data };
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  };
}

/** Like {@link parseProject} but throws a readable error. */
export function loadProject(input: unknown): Project {
  const result = parseProject(input);
  if (!result.ok) {
    const lines = result.issues.map((i) => `  ${i.path || "(root)"}: ${i.message}`);
    throw new Error(`Invalid MCP Studio project:\n${lines.join("\n")}`);
  }
  return result.project;
}
