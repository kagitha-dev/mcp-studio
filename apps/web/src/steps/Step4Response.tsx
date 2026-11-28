import { buildToolDefinition, type ErrorCase, type Tool } from "@mcp-studio/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArgsForm, ResultView, toArguments, type ArgValues } from "../components/ToolCall";
import { coachForExchange } from "../lib/coach";
import { inferOutputSchema, relaxOptionalInputs } from "../lib/outputSchema";
import { SPEC } from "../lib/spec";
import { useStore } from "../lib/store";
import { resultOf, type Exchange } from "../runtime/runtime";
import { actions, studio } from "../state/studio";
import { callLatest } from "../state/sync";
import { ToolTabs } from "./Step3BuildTool";
import { Challenge, StepHeading } from "./StepHeading";

export function Step4Response() {
  const tools = useStore(studio, (s) => s.project.tools);
  const index = useStore(studio, (s) => s.toolIndex);
  const done = useStore(studio, (s) => s.completed.includes(4));
  const tool = tools[index];

  if (!tool) {
    return (
      <>
        <StepHeading n={4} title="Write the response">
          First you need a tool to respond with.
        </StepHeading>
        <div className="row">
          <button type="button" className="btn primary" onClick={() => actions.goToStep(3)}>
            ← Build your first tool
          </button>
        </div>
      </>
    );
  }
  return <Composer key={index} tool={tool} index={index} done={done} />;
}

function Composer({ tool, index, done }: { tool: Tool; index: number; done: boolean }) {
  const update = (fn: (t: Tool) => Tool) => actions.updateTool(index, fn);
  const action = tool.action;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [values, setValues] = useState<ArgValues>({});
  const [last, setLast] = useState<Exchange | null>(null);
  const [sawOk, setSawOk] = useState(false);
  const [sawError, setSawError] = useState(false);
  const [sending, setSending] = useState(false);

  const definition = useMemo(() => {
    try {
      return buildToolDefinition(tool);
    } catch {
      return null;
    }
  }, [tool]);

  useEffect(() => {
    if (sawOk && sawError && !done) actions.complete(4);
  }, [sawOk, sawError, done]);

  const hasText = action.type === "template" || action.type === "http";
  const supportsStructured = action.type === "template" || action.type === "http";
  const structured = "structured" in action ? action.structured : undefined;
  const [structuredText, setStructuredText] = useState(() => (structured === undefined ? "" : JSON.stringify(structured, null, 2)));
  const [structuredError, setStructuredError] = useState<string | null>(null);

  const insert = (token: string) => {
    if (!hasText) return;
    const el = textRef.current;
    const current = action.text ?? "";
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    update((t) => ({ ...t, action: { ...t.action, text: next } as Tool["action"] }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const setStructured = (text: string) => {
    setStructuredText(text);
    if (!supportsStructured) return;
    try {
      const value = JSON.parse(text);
      setStructuredError(null);
      const schema = relaxOptionalInputs(inferOutputSchema(value, tool.inputs), value, tool.inputs);
      update((t) => ({ ...t, action: { ...t.action, structured: value } as Tool["action"], outputSchema: schema }));
    } catch (error) {
      setStructuredError((error as Error).message);
    }
  };

  const toggleStructured = (on: boolean) => {
    if (on) {
      const seed: Record<string, string> = {};
      for (const input of tool.inputs) seed[input.name] = `{{${input.name}}}`;
      setStructured(JSON.stringify(seed, null, 2));
      actions.say({
        did: "turned on structured output.",
        wire: "tools/list now includes an outputSchema, and each result carries structuredContent next to the text.",
        why: "Text is for the model. Structured content is typed data for programs; the server must keep it matching the schema.",
        spec: SPEC.structured,
      });
    } else {
      setStructuredText("");
      update((t) => {
        const { structured: _drop, ...rest } = t.action as Tool["action"] & { structured?: unknown };
        return { ...t, action: rest as Tool["action"], outputSchema: undefined };
      });
    }
  };

  const setCases = (cases: ErrorCase[]) => update((t) => ({ ...t, errorCases: cases }));
  const firstInput = tool.inputs[0]?.name ?? "";

  async function send(args: Record<string, unknown>) {
    setSending(true);
    const exchange = await callLatest(tool.name, args);
    setSending(false);
    setLast(exchange);
    const result = resultOf(exchange);
    if (result && !result.isError) setSawOk(true);
    if (result?.isError) setSawError(true);
    actions.say(coachForExchange(exchange, `called ${tool.name} with ${JSON.stringify(args)}.`));
  }

  return (
    <>
      <StepHeading n={4} title="Write the response">
        Decide what goes back to the model: the text it reads, optional structured data for programs, and what happens when the input is no good.
      </StepHeading>
      <ToolTabs />

      <section className="stack-lg" aria-labelledby="r-text-label">
        {hasText ? (
          <div className="stack">
            <label id="r-text-label" className="lbl" htmlFor="r-text">
              Text for the model
            </label>
            <textarea
              id="r-text"
              ref={textRef}
              className="inp"
              rows={3}
              value={action.text ?? ""}
              placeholder={action.type === "http" ? "{{response}}" : ""}
              onChange={(e) => update((t) => ({ ...t, action: { ...t.action, text: e.target.value } as Tool["action"] }))}
            />
            <div className="placeholder-chips" aria-label="Insert a placeholder">
              {tool.inputs.map((i) => (
                <button key={i.name} type="button" onClick={() => insert(`{{${i.name}}}`)}>
                  {`{{${i.name}}}`}
                </button>
              ))}
              {action.type === "http" ? (
                <button type="button" onClick={() => insert("{{response}}")}>
                  {"{{response}}"}
                </button>
              ) : null}
              <button type="button" onClick={() => insert(`{{${firstInput} | upper}}`)} disabled={!firstInput}>
                {"| upper"}
              </button>
            </div>
            <p className="hint">
              Write it for a reader who only has this text. Say what the numbers mean; the model cannot see your code.
              {action.type === "http" ? " {{response.field}} reads a field from the API's JSON reply." : ""}
            </p>
          </div>
        ) : (
          <p className="hint">A JavaScript action's return value is the text (a string) or the structured output (an object).</p>
        )}

        {supportsStructured ? (
          <div className="stack">
            <label className="check" style={{ fontWeight: 600 }}>
              <input type="checkbox" checked={structured !== undefined} onChange={(e) => toggleStructured(e.target.checked)} />
              Also return structured data
            </label>
            {structured !== undefined ? (
              <>
                <label className="sr-only" htmlFor="r-structured">
                  Structured output template (JSON)
                </label>
                <textarea
                  id="r-structured"
                  className="inp"
                  rows={5}
                  spellCheck={false}
                  value={structuredText}
                  aria-invalid={!!structuredError}
                  onChange={(e) => setStructured(e.target.value)}
                />
                <p className="hint" style={{ color: structuredError ? "var(--accent)" : undefined }}>
                  {structuredError ? `Not valid JSON yet: ${structuredError}` : 'A value of exactly "{{input}}" keeps the input\'s type. The outputSchema is inferred from this.'}
                </p>
              </>
            ) : null}
          </div>
        ) : null}

        <ErrorCases tool={tool} onChange={setCases} />
      </section>

      <section className="card soft stack" style={{ gap: 14 }} aria-labelledby="try-title">
        <div className="row">
          <span id="try-title" className="kick">
            Try it: send tools/call to your server
          </span>
        </div>
        {definition ? (
          <ArgsForm schema={definition.inputSchema} values={values} onChange={setValues} />
        ) : (
          <p className="hint">Fix the tool's name and inputs in step 3 first.</p>
        )}
        <div className="row">
          <button type="button" className="btn inkfill" disabled={!definition || sending} onClick={() => definition && void send(toArguments(definition.inputSchema, values))}>
            {sending ? "Sending…" : "Send tools/call"}
          </button>
          {tool.errorCases[0] ? (
            <button
              type="button"
              className="btn"
              disabled={!definition || sending}
              onClick={() => {
                const c = tool.errorCases[0]!;
                const sample = c.when.op === "equals" ? (c.when.value ?? "") : c.when.op === "matches" ? sampleFor(c.when.value ?? "") : "";
                void send({ ...(definition ? toArguments(definition.inputSchema, values) : {}), [c.when.input]: sample });
              }}
            >
              Trigger the error case
            </button>
          ) : null}
        </div>
        {last ? <ResultView exchange={last} /> : null}
      </section>

      <Challenge done={done}>
        Get one normal result {sawOk ? "✓" : ""} and one tool error {sawError ? "✓" : ""} back from your server. Compare how the two look on the stage.
      </Challenge>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => actions.setTab("test")}>
          Next: Test it like an API →
        </button>
      </div>
    </>
  );
}

/** A value that trips a `matches` error case, for the common blank-check pattern. */
function sampleFor(pattern: string): string {
  try {
    return new RegExp(pattern).test(" ") ? " " : "";
  } catch {
    return "";
  }
}

function ErrorCases({ tool, onChange }: { tool: Tool; onChange: (cases: ErrorCase[]) => void }) {
  const cases = tool.errorCases;
  const set = (i: number, patch: { message?: string; when?: Partial<ErrorCase["when"]> }) =>
    onChange(cases.map((c, j) => (j === i ? { ...c, ...patch, when: { ...c.when, ...patch.when } } : c)));

  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="lbl">Error cases</span>
      <p className="hint">When a condition matches, the tool returns your message with isError: true. The model reads it and can ask the user or retry.</p>
      {cases.map((c, i) => (
        <div key={i} className="card soft stack" style={{ gap: 8, padding: 12 }}>
          <div className="row">
            <span className="hint">When</span>
            <select className="inp small" style={{ width: "auto" }} aria-label="Input to check" value={c.when.input} onChange={(e) => set(i, { when: { input: e.target.value } })}>
              {tool.inputs.map((input) => (
                <option key={input.name}>{input.name}</option>
              ))}
            </select>
            <select className="inp small" style={{ width: "auto" }} aria-label="Condition" value={c.when.op} onChange={(e) => set(i, { when: { op: e.target.value as ErrorCase["when"]["op"] } })}>
              <option value="missing">is missing or empty</option>
              <option value="equals">equals</option>
              <option value="matches">matches the pattern</option>
            </select>
            {c.when.op !== "missing" ? (
              <input className="inp small" style={{ width: 160 }} aria-label="Value" value={c.when.value ?? ""} onChange={(e) => set(i, { when: { value: e.target.value } })} />
            ) : null}
            <span className="spacer" />
            <button type="button" className="btn quiet" aria-label="Remove error case" onClick={() => onChange(cases.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
          <label className="sr-only" htmlFor={`ec-${i}`}>
            Message for the model
          </label>
          <input id={`ec-${i}`} className="inp small prose" placeholder="Message for the model" value={c.message} onChange={(e) => set(i, { message: e.target.value })} />
        </div>
      ))}
      <button
        type="button"
        className="btn dashed"
        style={{ alignSelf: "flex-start" }}
        disabled={tool.inputs.length === 0}
        onClick={() => {
          const input = tool.inputs[0]!.name;
          onChange([...cases, { when: { input, op: "matches", value: "^\\s*$" }, message: `Please give a ${input}: it was blank.` }]);
          actions.say({
            did: "added an error case.",
            wire: "nothing yet. When it matches, the result comes back as content with isError: true.",
            why: "Required-field checks happen automatically from the schema. Error cases cover what a schema cannot, like a blank string.",
            spec: SPEC.toolErrors,
          });
        }}
      >
        + Add error case
      </button>
    </div>
  );
}
