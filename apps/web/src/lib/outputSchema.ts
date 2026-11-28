import type { ToolInput } from "@mcp-studio/core";

type Schema = Record<string, unknown>;

const WHOLE = /^\{\{\s*([A-Za-z_][\w.]*)\s*(\|[^}]*)?\}\}$/;

/**
 * Infers an outputSchema from a structured-output template, so the learner
 * sees how their data becomes a typed contract. `"{{days}}"` takes the input's
 * type; values read from an HTTP response are left open.
 */
export function inferOutputSchema(template: unknown, inputs: ToolInput[]): Schema {
  if (typeof template === "string") {
    const match = WHOLE.exec(template);
    if (match) {
      const [root] = (match[1] ?? "").split(".");
      if (match[2]) return { type: "string" };
      const input = inputs.find((i) => i.name === root);
      if (input && !(match[1] ?? "").includes(".")) {
        return { type: input.type === "choice" ? "string" : input.type };
      }
      return {};
    }
    return { type: "string" };
  }
  if (typeof template === "number") return { type: Number.isInteger(template) ? "integer" : "number" };
  if (typeof template === "boolean") return { type: "boolean" };
  if (template === null) return { type: "null" };
  if (Array.isArray(template)) {
    return template.length > 0 ? { type: "array", items: inferOutputSchema(template[0], inputs) } : { type: "array" };
  }
  if (typeof template === "object") {
    const properties: Record<string, Schema> = {};
    for (const [key, value] of Object.entries(template as Record<string, unknown>)) properties[key] = inferOutputSchema(value, inputs);
    return { type: "object", properties, required: Object.keys(properties) };
  }
  return {};
}

/** Required inputs may be missing from the call only if optional; mark those leaves nullable-free by dropping them from `required`. */
export function relaxOptionalInputs(schema: Schema, template: unknown, inputs: ToolInput[]): Schema {
  if (schema.type !== "object" || !template || typeof template !== "object" || Array.isArray(template)) return schema;
  const optional = new Set(inputs.filter((i) => !i.required && i.default === undefined).map((i) => i.name));
  const required = Object.entries(template as Record<string, unknown>)
    .filter(([, value]) => {
      const match = typeof value === "string" ? WHOLE.exec(value) : null;
      return !(match && optional.has(match[1] ?? ""));
    })
    .map(([key]) => key);
  return { ...schema, required };
}
