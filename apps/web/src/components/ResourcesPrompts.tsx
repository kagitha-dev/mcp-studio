import { useEffect, useState } from "react";
import { coachForExchange } from "../lib/coach";
import { SPEC } from "../lib/spec";
import { learner } from "../runtime/instances";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { actions } from "../state/studio";
import { JsonView } from "./JsonView";

interface ListedResource {
  uri: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
}

export function ResourcesPanel() {
  const [resources, setResources] = useState<ListedResource[] | null>(null);
  const [read, setRead] = useState<Exchange | null>(null);

  useEffect(() => {
    void (async () => {
      const exchange = await learner().send("resources/list", {}, "tester");
      setResources(errorOf(exchange) ? [] : ((resultOf(exchange)?.resources ?? []) as ListedResource[]));
    })();
  }, []);

  if (resources === null) return <p className="hint">Asking for resources/list…</p>;
  if (resources.length === 0) {
    return <p className="callout">This server offers no resources. The Hello world and Database blueprints have some.</p>;
  }
  const open = async (uri: string) => {
    const exchange = await learner().send("resources/read", { uri }, "tester");
    setRead(exchange);
    actions.say({
      ...coachForExchange(exchange, `read the resource ${uri}.`),
      why: "Resources are data the app chooses to give the model as context. The model doesn't call them the way it calls tools.",
      spec: SPEC.resources,
    });
  };
  const contents = ((read ? resultOf(read)?.contents : undefined) ?? []) as { uri: string; text?: string; mimeType?: string }[];
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="toolcards">
        {resources.map((r) => (
          <button key={r.uri} type="button" className="toolcard" onClick={() => void open(r.uri)}>
            <span className="mono">{r.title ?? r.name}</span>
            <span>
              <span className="mono" style={{ fontSize: 12 }}>
                {r.uri}
              </span>
              {r.description ? ` · ${r.description}` : ""}
            </span>
          </button>
        ))}
      </div>
      {read && errorOf(read) ? <p className="callout">{errorOf(read)!.message}</p> : null}
      {contents.map((c) => (
        <div key={c.uri} className="stack" style={{ gap: 6 }}>
          <span className="kick">
            {c.uri} · {c.mimeType}
          </span>
          <pre className="code tall">{c.text}</pre>
        </div>
      ))}
    </div>
  );
}

interface ListedPrompt {
  name: string;
  title?: string;
  description?: string;
  arguments?: { name: string; description?: string; required?: boolean }[];
}

export function PromptsPanel() {
  const [prompts, setPrompts] = useState<ListedPrompt[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [got, setGot] = useState<Exchange | null>(null);

  useEffect(() => {
    void (async () => {
      const exchange = await learner().send("prompts/list", {}, "tester");
      const list = errorOf(exchange) ? [] : ((resultOf(exchange)?.prompts ?? []) as ListedPrompt[]);
      setPrompts(list);
      setSelected(list[0]?.name ?? null);
    })();
  }, []);

  if (prompts === null) return <p className="hint">Asking for prompts/list…</p>;
  if (prompts.length === 0) return <p className="callout">This server offers no prompts. Hello world, Database and GitHub have one each.</p>;
  const prompt = prompts.find((p) => p.name === selected);

  const get = async () => {
    if (!prompt) return;
    const args = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));
    const exchange = await learner().send("prompts/get", { name: prompt.name, arguments: args }, "tester");
    setGot(exchange);
    actions.say({
      ...coachForExchange(exchange, `filled in the ${prompt.name} prompt.`),
      why: "Prompts are templates the user picks, usually from a menu or a slash command. The server fills them in; the host sends them to the model.",
      spec: SPEC.prompts,
    });
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row" role="radiogroup" aria-label="Prompt">
        {prompts.map((p) => (
          <button key={p.name} type="button" role="radio" aria-checked={p.name === selected} className="opt mono" onClick={() => (setSelected(p.name), setValues({}), setGot(null))}>
            {p.name}
          </button>
        ))}
      </div>
      {prompt ? (
        <section className="card soft stack" style={{ gap: 12 }}>
          {prompt.description ? <p className="hint" style={{ fontSize: 14 }}>{prompt.description}</p> : null}
          {(prompt.arguments ?? []).map((a) => (
            <div key={a.name} className="stack">
              <label className="lbl" htmlFor={`pa-${a.name}`}>
                <span className="mono">{a.name}</span>{" "}
                {a.required ? <span style={{ color: "var(--accent)" }}>required</span> : <span className="hint" style={{ display: "inline" }}>optional</span>}
                {a.description ? <span className="hint" style={{ display: "block", fontWeight: 400 }}>{a.description}</span> : null}
              </label>
              <input id={`pa-${a.name}`} className="inp" value={values[a.name] ?? ""} onChange={(e) => setValues({ ...values, [a.name]: e.target.value })} />
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn inkfill" onClick={() => void get()}>
              Send prompts/get
            </button>
          </div>
        </section>
      ) : null}
      {got ? errorOf(got) ? <p className="callout">{errorOf(got)!.message}</p> : <JsonView value={resultOf(got)?.messages} label="Prompt messages" /> : null}
    </div>
  );
}
