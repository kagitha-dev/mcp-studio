/**
 * A tiny, safe template language: `{{ path.to.value | filter }}`.
 *
 * No code execution. Paths are dotted property lookups into a context object;
 * filters are a fixed list. Used for template actions, HTTP URLs and bodies,
 * response shaping and prompt messages.
 */

const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const WHOLE_TOKEN = /^\{\{\s*([^{}]+?)\s*\}\}$/;

type Filter = (value: unknown) => unknown;

const FILTERS: Record<string, Filter> = {
  url: (v) => encodeURIComponent(stringify(v)),
  json: (v) => JSON.stringify(v ?? null),
  upper: (v) => stringify(v).toUpperCase(),
  lower: (v) => stringify(v).toLowerCase(),
  trim: (v) => stringify(v).trim(),
  /** Shows a dash where a value is missing, so a line never ends in a gap. */
  dash: (v) => stringify(v) || "-",
};

export const TEMPLATE_FILTERS = Object.keys(FILTERS);

export function lookup(context: unknown, path: string): unknown {
  if (path === "" || path === ".") return context;
  let current: unknown = context;
  for (const part of path.split(".")) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current) && /^\d+$/.test(part)) {
      current = current[Number(part)];
    } else if (typeof current === "object" && Object.prototype.hasOwnProperty.call(current, part)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function stringify(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function evaluate(expression: string, context: unknown): unknown {
  const [pathPart, ...filterParts] = expression.split("|").map((s) => s.trim());
  let value = lookup(context, pathPart ?? "");
  for (const name of filterParts) {
    const filter = FILTERS[name];
    if (!filter) throw new TemplateError(`Unknown filter "${name}". Available: ${TEMPLATE_FILTERS.join(", ")}`);
    value = filter(value);
  }
  return value;
}

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateError";
  }
}

/** Renders a string template. Missing values render as an empty string. */
export function renderString(template: string, context: unknown): string {
  return template.replace(TOKEN, (_match, expression: string) => stringify(evaluate(expression, context)));
}

/**
 * Renders a JSON template. A string leaf that is exactly one `{{token}}` keeps
 * the looked-up value's type (number, object, ...); other strings interpolate.
 */
export function renderValue(template: unknown, context: unknown): unknown {
  if (typeof template === "string") {
    const whole = WHOLE_TOKEN.exec(template);
    if (whole) return evaluate(whole[1] ?? "", context);
    return renderString(template, context);
  }
  if (Array.isArray(template)) return template.map((item) => renderValue(item, context));
  if (template && typeof template === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(template)) out[key] = renderValue(value, context);
    return out;
  }
  return template;
}

/** Lists the root names a template references, e.g. `{{city | url}}` gives `city`. */
export function referencedNames(template: unknown): string[] {
  const names = new Set<string>();
  const visit = (node: unknown) => {
    if (typeof node === "string") {
      for (const match of node.matchAll(TOKEN)) {
        const root = (match[1] ?? "").split("|")[0]?.trim().split(".")[0];
        if (root) names.add(root);
      }
    } else if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === "object") Object.values(node).forEach(visit);
  };
  visit(template);
  return [...names];
}
