/**
 * Turns project entries into the exact definitions a client receives.
 * This is "What the model sees" in the studio.
 */
import type { Prompt, Resource, Tool, ToolInput } from "./project.js";

export interface JsonSchema {
  type?: string;
  [key: string]: unknown;
}

export function inputToJsonSchema(input: ToolInput): JsonSchema {
  const schema: JsonSchema =
    input.type === "choice" ? { type: "string", enum: [...(input.choices ?? [])] } : { type: input.type };
  if (input.description) schema.description = input.description;
  if (input.default !== undefined) schema.default = input.default;
  if (input.type === "number" || input.type === "integer") {
    if (input.minimum !== undefined) schema.minimum = input.minimum;
    if (input.maximum !== undefined) schema.maximum = input.maximum;
  }
  return schema;
}

export function buildInputSchema(inputs: ToolInput[]): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  for (const input of inputs) properties[input.name] = inputToJsonSchema(input);
  const required = inputs.filter((i) => i.required).map((i) => i.name);
  const schema: JsonSchema = { type: "object", properties };
  if (required.length > 0) schema.required = required;
  schema.additionalProperties = false;
  return schema;
}

export interface ToolDefinition {
  name: string;
  title?: string;
  description: string;
  inputSchema: JsonSchema;
  outputSchema?: JsonSchema;
  annotations?: Record<string, unknown>;
}

/** Default hints derived from the action, overridden by explicit annotations. */
function defaultAnnotations(tool: Tool): Record<string, boolean> {
  switch (tool.action.type) {
    case "template":
      return { readOnlyHint: true, openWorldHint: false };
    case "http":
      return tool.action.method === "GET"
        ? { readOnlyHint: true, openWorldHint: true }
        : { readOnlyHint: false, openWorldHint: true };
    case "sql":
      return tool.action.allowWrites
        ? { readOnlyHint: false, destructiveHint: true, openWorldHint: false }
        : { readOnlyHint: true, openWorldHint: false };
    case "file":
      return { readOnlyHint: true, openWorldHint: false };
    case "script":
      return {};
  }
}

export function buildToolDefinition(tool: Tool): ToolDefinition {
  const definition: ToolDefinition = {
    name: tool.name,
    description: tool.description,
    inputSchema: buildInputSchema(tool.inputs),
  };
  if (tool.title) definition.title = tool.title;
  if (tool.outputSchema) definition.outputSchema = tool.outputSchema as JsonSchema;
  const annotations = { ...defaultAnnotations(tool), ...stripUndefined(tool.annotations ?? {}) };
  if (Object.keys(annotations).length > 0) definition.annotations = annotations;
  return definition;
}

export function buildResourceDefinition(resource: Resource): Record<string, unknown> {
  return stripUndefined({
    uri: resource.uri,
    name: resource.name,
    title: resource.title,
    description: resource.description,
    mimeType: resource.mimeType,
  });
}

export function buildPromptDefinition(prompt: Prompt): Record<string, unknown> {
  return stripUndefined({
    name: prompt.name,
    title: prompt.title,
    description: prompt.description,
    arguments: prompt.arguments.length
      ? prompt.arguments.map((a) => stripUndefined({ name: a.name, description: a.description, required: a.required }))
      : undefined,
  });
}

function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
