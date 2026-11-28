import type { Action, ProjectIssue, Tool, ToolInput } from "@mcp-studio/core";
import { useEffect, useMemo, useState } from "react";
import { lintTool } from "../lib/lint";
import { SPEC } from "../lib/spec";
import { useStore } from "../lib/store";
import { actions, studio } from "../state/studio";
import { Challenge, StepHeading } from "./StepHeading";

const TYPE_LABELS: Record<ToolInput["type"], string> = {
  string: "text",
  number: "number",
  integer: "whole number",
  boolean: "yes / no",
  choice: "choice",
};

const ACTIONS: { type: Action["type"]; label: string; available: boolean }[] = [
  { type: "template", label: "Template", available: true },
  { type: "http", label: "HTTP call", available: true },
  { type: "sql", label: "SQL query", available: true },
  { type: "file", label: "File read", available: true },
  { type: "script", label: "JavaScript", available: true },
];

function defaultAction(type: Action["type"], tool: Tool): Action {
  const first = tool.inputs[0]?.name ?? "input";
  switch (type) {
    case "template":
      return { type, text: `Result for {{${first}}}` };
    case "http":
      return { type, method: "GET", url: `https://api.example.com/search?q={{${first} | url}}`, text: "{{response}}" };
    case "script":
      return { type, code: `// input holds the arguments the model sent\nreturn \`You sent \${JSON.stringify(input)}\`;` };
    case "sql":
      return { type, query: "SELECT name, city FROM customers WHERE city = ?", params: tool.inputs[0] ? [first] : [], allowWrites: false };
    case "file":
      return { type, operation: "read", path: `{{${first}}}` };
  }
}

export function ToolTabs() {
  const tools = useStore(studio, (s) => s.project.tools);
  const index = useStore(studio, (s) => s.toolIndex);
  if (tools.length <= 1) return null;
  return (
    <div className="row" role="tablist" aria-label="Your tools">
      {tools.map((t, i) => (
        <button key={i} type="button" role="tab" aria-selected={i === index} className={`opt mono${i === index ? " selected" : ""}`} onClick={() => actions.selectTool(i)}>
          {t.name || "(unnamed)"}
        </button>
      ))}
    </div>
  );
}

export function Step3BuildTool({ issues }: { issues: ProjectIssue[] }) {
  const tools = useStore(studio, (s) => s.project.tools);
  const index = useStore(studio, (s) => s.toolIndex);
  const done = useStore(studio, (s) => s.completed.includes(3));
  const tool = tools[index];
  const report = useMemo(() => (tool ? lintTool(tool) : null), [tool]);
  const toolIssues = issues.filter((i) => i.path.startsWith(`tools.${index}.`) || i.path === `tools.${index}`);

  const passes = !!tool && report?.level === "good" && tool.inputs.length > 0 && toolIssues.length === 0;
  useEffect(() => {
    if (passes && !done) {
      actions.complete(3);
      actions.say({
        did: `finished the contract for ${tool!.name}.`,
        wire: "tools/list now returns your definition, exactly as shown in “What the model sees”.",
        why: "A model can only use a tool it understands. A clear description plus a typed schema is that understanding.",
        spec: SPEC.tools,
      });
    }
  }, [passes, done, tool]);

  if (!tool) {
    return (
      <>
        <StepHeading n={3} title="Build your first tool">
          A tool is a contract: a name, a description the model reads, and the inputs it must send. You will write all three, and the definition builds beside
          the form as you type.
        </StepHeading>
        <div className="row">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              actions.addTool();
              actions.say({
                did: "created a tool called get_weather.",
                wire: "after a moment, the studio sends tools/list and your server returns one tool.",
                why: "Clients learn what a server offers only by asking. Nothing is announced ahead of time.",
                spec: SPEC.tools,
              });
            }}
          >
            Start my first tool
          </button>
        </div>
      </>
    );
  }

  const update = (fn: (t: Tool) => Tool) => actions.updateTool(index, fn);
  const setInput = (i: number, patch: Partial<ToolInput>) =>
    update((t) => ({ ...t, inputs: t.inputs.map((input, j) => (j === i ? ({ ...input, ...patch } as ToolInput) : input)) }));

  const addInput = () => {
    const used = new Set(tool.inputs.map((i) => i.name));
    let name = "days";
    for (let n = 2; used.has(name); n++) name = `input_${n}`;
    update((t) => ({ ...t, inputs: [...t.inputs, { name, type: "number", required: false, description: "" }] }));
    actions.say({
      did: `added an optional input called ${name}.`,
      wire: "your server's tools/list result now includes it in the schema.",
      why: "The model never sees your code. The schema is how it knows what to send.",
      spec: SPEC.tools,
    });
  };

  const fieldError = (suffix: string) => toolIssues.find((i) => i.path === `tools.${index}.${suffix}`)?.message;

  return (
    <>
      <StepHeading n={3} title="Build your first tool">
        A tool is a contract: a name, a description the model reads, and the inputs it must send.
      </StepHeading>

      <div className="row">
        <ToolTabs />
        <span className="spacer" />
        <button type="button" className="btn quiet" onClick={() => actions.addTool({ ...defaultTool(), name: "new_tool" })}>
          + New tool
        </button>
        {tools.length > 1 ? (
          <button type="button" className="btn quiet" onClick={() => actions.removeTool(index)}>
            Delete this tool
          </button>
        ) : null}
      </div>

      <div className="stack">
        <label className="lbl" htmlFor="t-name">
          Name
        </label>
        <input
          id="t-name"
          className="inp"
          value={tool.name}
          aria-invalid={!!fieldError("name")}
          aria-describedby="t-name-hint"
          onChange={(e) => update((t) => ({ ...t, name: e.target.value }))}
          onBlur={() =>
            actions.say({
              did: `named the tool ${tool.name}.`,
              wire: `the model will send "name": "${tool.name}" in tools/call, and the client mirrors it into the Mcp-Name header.`,
              why: "Names are identifiers, not prose: letters, digits, _ - . only, so they are safe in HTTP headers.",
              spec: SPEC.headers,
            })
          }
        />
        <p id="t-name-hint" className="hint" style={{ color: fieldError("name") ? "var(--accent)" : undefined }}>
          {fieldError("name") ?? "What the model calls. Lowercase verb_noun works best."}
        </p>
      </div>

      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <label className="lbl" htmlFor="t-desc">
            Description
          </label>
          {report ? <span className={`badge ${report.level}`}>● {report.label}</span> : null}
        </div>
        <textarea
          id="t-desc"
          className="inp prose"
          rows={3}
          value={tool.description}
          placeholder="Get the current weather for a city. Use when the user asks about weather right now."
          aria-describedby="t-desc-lint"
          onChange={(e) => update((t) => ({ ...t, description: e.target.value }))}
          onBlur={() =>
            actions.say({
              did: "edited the description.",
              wire: "tools/list carries it word for word. It is the only explanation the model gets.",
              why: report?.level === "good" ? "It says what the tool does and when to use it. That is what a model needs to choose." : (report?.findings[0]?.message ?? ""),
              spec: SPEC.tools,
            })
          }
        />
        {report && report.findings.length > 0 ? (
          <ul id="t-desc-lint" className="findings">
            {report.findings.map((f, i) => (
              <li key={i} className={f.level}>
                {f.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="lbl" id="inputs-label">
          Inputs
        </span>
        <div className="scroll-x">
          <div className="inputs-table" role="group" aria-labelledby="inputs-label">
            <span className="head">Name</span>
            <span className="head">Type</span>
            <span className="head">Required</span>
            <span className="head">Hint for the model</span>
            <span className="head">
              <span className="sr-only">Remove</span>
            </span>
            {tool.inputs.map((input, i) => (
              <InputRow
                key={i}
                input={input}
                error={fieldError(`inputs.${i}.name`) ?? fieldError(`inputs.${i}.choices`)}
                onChange={(patch) => setInput(i, patch)}
                onRemove={() => update((t) => ({ ...t, inputs: t.inputs.filter((_, j) => j !== i) }))}
              />
            ))}
          </div>
        </div>
        {fieldError("inputs.1") || toolIssues.some((i) => i.message.startsWith("Duplicate")) ? (
          <p className="hint" style={{ color: "var(--accent)" }}>
            Two inputs share a name.
          </p>
        ) : null}
        <button type="button" className="btn dashed" style={{ alignSelf: "flex-start" }} onClick={addInput}>
          + Add input
        </button>
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="lbl" id="action-label">
          What it does when called
        </span>
        <div className="row" role="radiogroup" aria-labelledby="action-label">
          {ACTIONS.map((a) => (
            <button
              key={a.type}
              type="button"
              role="radio"
              aria-checked={tool.action.type === a.type}
              className="opt"
              disabled={!a.available}
              title={
                a.type === "sql"
                  ? "Runs against the sample shop database (SQLite in your browser)"
                  : a.type === "file"
                    ? "Reads the sample files, or a folder you share from the File server walkthrough"
                    : undefined
              }
              onClick={() => {
                if (tool.action.type === a.type) return;
                update((t) => ({ ...t, action: defaultAction(a.type, t), outputSchema: undefined }));
                actions.say({
                  did: `switched the action to ${a.label}.`,
                  wire: "nothing changes in tools/list: the model cannot see how a tool works, only its contract.",
                  why: "The same definition can be backed by a template, an API or code. You can swap the inside without breaking any client.",
                });
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <ActionConfig tool={tool} onChange={(action) => update((t) => ({ ...t, action }))} />
        <ActionJson key={`${index}-${tool.action.type}`} tool={tool} onChange={(action) => update((t) => ({ ...t, action }))} />
      </div>

      <Challenge done={done}>Give your tool at least one input and a description the linter calls “clear to a model”.</Challenge>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => actions.goToStep(4)}>
          Next: Write the response →
        </button>
      </div>
    </>
  );
}

function defaultTool(): Tool {
  return {
    name: "new_tool",
    description: "",
    inputs: [{ name: "query", type: "string", required: true, description: "" }],
    errorCases: [],
    action: { type: "template", text: "You asked about {{query}}." },
  };
}

function InputRow({
  input,
  error,
  onChange,
  onRemove,
}: {
  input: ToolInput;
  error?: string;
  onChange: (patch: Partial<ToolInput>) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <input className="inp small" aria-label="Input name" value={input.name} aria-invalid={!!error} title={error} onChange={(e) => onChange({ name: e.target.value })} />
      <div className="stack" style={{ gap: 4 }}>
        <select
          className="inp small"
          aria-label={`Type of ${input.name}`}
          value={input.type}
          onChange={(e) => {
            const type = e.target.value as ToolInput["type"];
            onChange({ type, choices: type === "choice" ? (input.choices?.length ? input.choices : ["option_a", "option_b"]) : undefined, default: undefined });
          }}
        >
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {input.type === "choice" ? (
          <input
            className="inp small"
            aria-label={`Choices for ${input.name}, comma separated`}
            placeholder="a, b, c"
            value={(input.choices ?? []).join(", ")}
            onChange={(e) =>
              onChange({
                choices: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        ) : null}
      </div>
      <label className="check">
        <input type="checkbox" checked={input.required} onChange={(e) => onChange({ required: e.target.checked })} />
        <span className="sr-only">{input.name} is </span>required
      </label>
      <input
        className="inp small prose"
        aria-label={`Hint for ${input.name}`}
        placeholder="e.g. City name"
        value={input.description ?? ""}
        onChange={(e) => onChange({ description: e.target.value })}
      />
      <button type="button" className="btn quiet" aria-label={`Remove ${input.name}`} onClick={onRemove}>
        ✕
      </button>
    </>
  );
}

function ActionConfig({ tool, onChange }: { tool: Tool; onChange: (a: Action) => void }) {
  const action = tool.action;
  switch (action.type) {
    case "template":
      return (
        <div className="stack">
          <label className="lbl" htmlFor="a-text">
            Text it returns
          </label>
          <textarea id="a-text" className="inp" rows={2} value={action.text} onChange={(e) => onChange({ ...action, text: e.target.value })} />
          <p className="hint">Use {"{{input}}"} to insert what the model sent. You will shape the full response in step 4.</p>
        </div>
      );
    case "http":
      return (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <label className="sr-only" htmlFor="a-method">
              HTTP method
            </label>
            <select
              id="a-method"
              className="inp"
              style={{ width: 110, flex: "none" }}
              value={action.method}
              onChange={(e) => onChange({ ...action, method: e.target.value as typeof action.method })}
            >
              {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="a-url">
              URL template
            </label>
            <input id="a-url" className="inp" value={action.url} onChange={(e) => onChange({ ...action, url: e.target.value })} />
          </div>
          <p className="hint">
            Use {"{{city | url}}"} to put an input into the URL safely. Calls run from your browser, so the API must allow cross-origin requests (CORS);
            api.github.com does, most private APIs do not.
          </p>
        </div>
      );
    case "script":
      return (
        <div className="stack">
          <label className="lbl" htmlFor="a-code">
            Function body
          </label>
          <textarea id="a-code" className="inp" rows={5} spellCheck={false} value={action.code} onChange={(e) => onChange({ ...action, code: e.target.value })} />
          <p className="hint">Runs in a sandboxed worker with a 3 second limit. Return a string for the model, or an object for structured output.</p>
        </div>
      );
    case "sql":
      return <SqlConfig tool={tool} action={action} onChange={onChange} />;
    case "file":
      return (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" role="radiogroup" aria-label="File operation">
            {(["read", "list", "search"] as const).map((op) => (
              <button key={op} type="button" role="radio" aria-checked={action.operation === op} className="opt" onClick={() => onChange({ ...action, operation: op })}>
                {op === "read" ? "Read a file" : op === "list" ? "List a folder" : "Search text"}
              </button>
            ))}
          </div>
          <label className="lbl" htmlFor="a-path">
            Path (relative to the shared folder)
          </label>
          <input id="a-path" className="inp" value={action.path} placeholder="{{path}} or notes" onChange={(e) => onChange({ ...action, path: e.target.value })} />
          {action.operation === "search" ? (
            <>
              <label className="lbl" htmlFor="a-query">
                Text to search for
              </label>
              <input id="a-query" className="inp" value={action.query ?? ""} placeholder="{{query}}" onChange={(e) => onChange({ ...action, query: e.target.value })} />
            </>
          ) : null}
          <p className="hint">
            Use {"{{path}}"} to let the model choose, or a fixed path to keep it in one place. Paths with “..” or a leading “/” are always refused.
          </p>
        </div>
      );
  }
}

function SqlConfig({ tool, action, onChange }: { tool: Tool; action: Extract<Action, { type: "sql" }>; onChange: (a: Action) => void }) {
  const fromInput = action.queryFrom !== undefined;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" role="radiogroup" aria-label="Where the query comes from">
        <button type="button" role="radio" aria-checked={!fromInput} className="opt" onClick={() => onChange({ ...action, queryFrom: undefined })}>
          Fixed query
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={fromInput}
          className="opt"
          disabled={tool.inputs.length === 0}
          onClick={() => onChange({ ...action, queryFrom: tool.inputs.find((i) => i.type === "string")?.name ?? tool.inputs[0]?.name })}
        >
          The model writes the query
        </button>
      </div>
      {fromInput ? (
        <div className="stack">
          <label className="lbl" htmlFor="a-from">
            Input that holds the SQL
          </label>
          <select id="a-from" className="inp" value={action.queryFrom} onChange={(e) => onChange({ ...action, queryFrom: e.target.value })}>
            {tool.inputs.map((i) => (
              <option key={i.name}>{i.name}</option>
            ))}
          </select>
        </div>
      ) : (
        <>
          <label className="lbl" htmlFor="a-sql">
            Query
          </label>
          <textarea id="a-sql" className="inp" rows={3} spellCheck={false} value={action.query} onChange={(e) => onChange({ ...action, query: e.target.value })} />
          <label className="lbl" htmlFor="a-params">
            Inputs bound to each ?, in order
          </label>
          <input
            id="a-params"
            className="inp"
            placeholder="city, limit"
            value={action.params.join(", ")}
            onChange={(e) =>
              onChange({
                ...action,
                params: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
          <p className="hint">Inputs are bound as parameters, never pasted into the SQL, so a model can't inject a second statement.</p>
        </>
      )}
      <label className="check" style={{ color: action.allowWrites ? "var(--accent)" : undefined, fontWeight: action.allowWrites ? 600 : 400 }}>
        <input type="checkbox" checked={action.allowWrites} onChange={(e) => onChange({ ...action, allowWrites: e.target.checked })} />
        Allow writes (INSERT, UPDATE, DELETE)
      </label>
      {action.allowWrites ? (
        <p className="callout" style={{ margin: 0 }}>
          This tool can change or delete data. Mark it with destructiveHint so hosts ask the user first, and never let the model write the SQL for a tool that can
          write.
        </p>
      ) : (
        <p className="hint">Read-only: only a single SELECT runs, inside a transaction that is always rolled back.</p>
      )}
    </div>
  );
}

/** The action exactly as stored in the project file, editable for anything the form doesn't cover (headers, response shaping). */
function ActionJson({ tool, onChange }: { tool: Tool; onChange: (a: Action) => void }) {
  const [text, setText] = useState(() => JSON.stringify(tool.action, null, 2));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // Only reformat when the action changed elsewhere, not while it is being typed here.
    setText((current) => {
      try {
        if (JSON.stringify(JSON.parse(current)) === JSON.stringify(tool.action)) return current;
      } catch {
        /* mid-edit */
      }
      return JSON.stringify(tool.action, null, 2);
    });
  }, [tool.action]);
  return (
    <details>
      <summary className="hint" style={{ cursor: "pointer", padding: "8px 0" }}>
        Edit the action as JSON (headers, response shape, everything)
      </summary>
      <div className="stack" style={{ gap: 6 }}>
        <label className="sr-only" htmlFor="a-json">
          Action JSON
        </label>
        <textarea
          id="a-json"
          className="inp"
          rows={10}
          spellCheck={false}
          value={text}
          aria-invalid={!!error}
          onChange={(e) => {
            setText(e.target.value);
            try {
              const value = JSON.parse(e.target.value) as Action;
              if (!value || typeof value !== "object" || !("type" in value)) throw new Error('needs a "type"');
              setError(null);
              onChange(value);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
        {error ? (
          <p className="hint" style={{ color: "var(--accent)" }}>
            Not applied yet: {error}
          </p>
        ) : (
          <p className="hint">Changes apply as you type. The project file schema is in docs/project-format.md.</p>
        )}
      </div>
    </details>
  );
}
