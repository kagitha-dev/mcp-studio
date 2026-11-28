import type { JsonSchema } from "@mcp-studio/core";
import { useEffect, useState } from "react";
import { coachForExchange } from "../lib/coach";
import { learner } from "../runtime/instances";
import { resultOf, type Exchange } from "../runtime/runtime";
import { actions } from "../state/studio";
import { callLatest } from "../state/sync";
import { PromptsPanel, ResourcesPanel } from "./ResourcesPrompts";
import { ArgsForm, ResultView, toArguments, type ArgValues } from "./ToolCall";

interface ListedTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: JsonSchema;
}

type View = "tools" | "resources" | "prompts";

export function Tester() {
  const [view, setView] = useState<View>("tools");
  return (
    <>
      <div className="stack">
        <span className="kick">§ 06 — Tester</span>
        <h1 className="title">Run your server like an API</h1>
        <p className="lead">
          Forms are generated from each definition, the same way a host knows what to send. Every run is a real request to your server.
        </p>
      </div>
      <div className="segmented" role="group" aria-label="What to test" style={{ maxWidth: 380 }}>
        {(["tools", "resources", "prompts"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
            {v[0]!.toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>
      {view === "tools" ? <ToolsTester /> : view === "resources" ? <ResourcesPanel /> : <PromptsPanel />}
    </>
  );
}

function ToolsTester() {
  const [tools, setTools] = useState<ListedTool[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [values, setValues] = useState<ArgValues>({});
  const [history, setHistory] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const exchange = await learner().send("tools/list", {}, "tester");
    const list = (resultOf(exchange)?.tools ?? []) as ListedTool[];
    setTools(list);
    setSelected((current) => (current && list.some((t) => t.name === current) ? current : (list[0]?.name ?? null)));
  }

  useEffect(() => {
    void refresh();
  }, []);

  const tool = tools.find((t) => t.name === selected);

  async function send() {
    if (!tool) return;
    setBusy(true);
    const args = toArguments(tool.inputSchema, values);
    const exchange = await callLatest(tool.name, args);
    setBusy(false);
    setHistory((h) => [exchange, ...h].slice(0, 5));
    if (resultOf(exchange) && !resultOf(exchange)?.isError) actions.complete(6);
    actions.say(coachForExchange(exchange, `ran ${tool.name} from the tester.`));
  }

  return (
    <>
      <div className="row">
        <span className="lbl">Tools from tools/list</span>
        <span className="spacer" />
        <button type="button" className="btn quiet" onClick={() => void refresh()}>
          ↻ Refresh tools/list
        </button>
      </div>
      {tools.length === 0 ? (
        <div className="callout">
          Your server has no tools yet.{" "}
          <button type="button" className="btn quiet" onClick={() => actions.goToStep(3)}>
            Build one →
          </button>
        </div>
      ) : (
        <div className="row" role="radiogroup" aria-label="Tool to run">
          {tools.map((t) => (
            <button
              key={t.name}
              type="button"
              role="radio"
              aria-checked={t.name === selected}
              className="opt mono"
              onClick={() => {
                setSelected(t.name);
                setValues({});
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {tool ? (
        <section className="card soft stack" style={{ gap: 14 }} aria-label={`Run ${tool.name}`}>
          <p className="hint" style={{ fontSize: 14 }}>
            {tool.description}
          </p>
          <ArgsForm schema={tool.inputSchema} values={values} onChange={setValues} />
          <div className="row">
            <button type="button" className="btn inkfill" disabled={busy} onClick={() => void send()}>
              {busy ? "Sending…" : "Send tools/call"}
            </button>
            <span className="hint">Leave a required field empty to see how validation errors reach the model.</span>
          </div>
        </section>
      ) : null}

      {history.length > 0 ? (
        <div className="stack" style={{ gap: 10 }}>
          <span className="kick">Latest result</span>
          <ResultView exchange={history[0]!} />
          <button type="button" className="btn quiet" style={{ alignSelf: "flex-start" }} onClick={() => actions.inspect(history[0]!.seq)}>
            See the full message in the inspector →
          </button>
        </div>
      ) : null}
    </>
  );
}
