import { useId } from "react";
import type { JsonSchema } from "@mcp-studio/core";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { JsonView } from "./JsonView";

export type ArgValues = Record<string, string | boolean>;

interface Property {
  type?: string;
  enum?: string[];
  description?: string;
  default?: unknown;
}

/** A form generated from a tool's inputSchema, as an API client would. */
export function ArgsForm({ schema, values, onChange }: { schema: JsonSchema; values: ArgValues; onChange: (v: ArgValues) => void }) {
  const base = useId();
  const properties = (schema.properties ?? {}) as Record<string, Property>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  const names = Object.keys(properties);
  if (names.length === 0) return <p className="hint">This tool takes no inputs.</p>;
  return (
    <div className="stack" style={{ gap: 12 }}>
      {names.map((name) => {
        const prop = properties[name]!;
        const id = `${base}-${name}`;
        const set = (value: string | boolean) => onChange({ ...values, [name]: value });
        const label = (
          <label className="lbl" htmlFor={id}>
            <span className="mono">{name}</span>{" "}
            {required.has(name) ? <span style={{ color: "var(--accent)", fontWeight: 600 }}>required</span> : <span className="hint" style={{ display: "inline" }}>optional</span>}
            {prop.description ? <span className="hint" style={{ display: "block", fontWeight: 400 }}>{prop.description}</span> : null}
          </label>
        );
        if (prop.type === "boolean") {
          return (
            <div key={name} className="stack">
              {label}
              <span className="check">
                <input id={id} type="checkbox" checked={values[name] === true} onChange={(e) => set(e.target.checked)} /> true
              </span>
            </div>
          );
        }
        if (prop.enum) {
          return (
            <div key={name} className="stack">
              {label}
              <select id={id} className="inp" value={String(values[name] ?? "")} onChange={(e) => set(e.target.value)}>
                <option value="">(not sent)</option>
                {prop.enum.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        return (
          <div key={name} className="stack">
            {label}
            <input
              id={id}
              className="inp"
              inputMode={prop.type === "number" || prop.type === "integer" ? "decimal" : undefined}
              value={String(values[name] ?? "")}
              placeholder={prop.default !== undefined ? `default: ${String(prop.default)}` : undefined}
              onChange={(e) => set(e.target.value)}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Turns form values into arguments. Empty fields are left out; numbers are
 * converted when they parse, otherwise sent as typed so the server's
 * validation can explain the problem.
 */
export function toArguments(schema: JsonSchema, values: ArgValues): Record<string, unknown> {
  const properties = (schema.properties ?? {}) as Record<string, Property>;
  const args: Record<string, unknown> = {};
  for (const [name, raw] of Object.entries(values)) {
    const type = properties[name]?.type;
    if (raw === "" || raw === undefined) continue;
    if (type === "boolean") {
      if (raw === true) args[name] = true;
      continue;
    }
    if ((type === "number" || type === "integer") && typeof raw === "string" && raw.trim() !== "" && !Number.isNaN(Number(raw))) {
      args[name] = Number(raw);
    } else args[name] = raw;
  }
  return args;
}

/** "What the model reads": the content of a tools/call result. */
export function ResultView({ exchange }: { exchange: Exchange }) {
  const result = resultOf(exchange);
  const error = errorOf(exchange);
  if (error) {
    return (
      <div className="result-box error" role="status">
        <span className="kick accent">Protocol error {error.code} · HTTP {exchange.response.status}</span>
        <p className="text">{error.message}</p>
        <p className="hint">The model never sees this: the request itself was rejected before any tool ran.</p>
      </div>
    );
  }
  if (!result) return null;
  const blocks = (result.content ?? []) as { type: string; text?: string }[];
  return (
    <div className={`result-box${result.isError ? " error" : ""}`} role="status">
      <span className={`kick ${result.isError ? "accent" : "ok"}`}>
        {result.isError ? "Tool error · isError: true" : `resultType: ${result.resultType}`} · {exchange.durationMs} ms
      </span>
      <span className="lbl">What the model reads</span>
      {blocks.map((block, i) => (
        <p key={i} className="text">
          {block.type === "text" ? block.text : JSON.stringify(block)}
        </p>
      ))}
      {result.structuredContent !== undefined ? (
        <>
          <span className="lbl">structuredContent</span>
          <JsonView value={result.structuredContent} label="Structured content" />
        </>
      ) : null}
    </div>
  );
}
