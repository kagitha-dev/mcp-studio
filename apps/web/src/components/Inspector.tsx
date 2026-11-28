import { useEffect } from "react";
import { explain } from "../lib/notes";
import { useStore } from "../lib/store";
import { errorOf, resultOf, wireLog, type Exchange } from "../runtime/runtime";
import { actions, studio } from "../state/studio";
import { BREAK_IT } from "./BreakIt";
import { JsonView } from "./JsonView";

export function Inspector() {
  const log = useStore(wireLog, (l) => l);
  const selected = useStore(studio, (s) => s.selected);
  const firstTool = useStore(studio, (s) => s.project.tools[0]?.name ?? "get_weather");
  const exchange = log.find((e) => e.seq === selected) ?? log.at(-1);

  useEffect(() => {
    if (log.length > 0) actions.complete(7);
  }, [log.length]);

  const breakIt = async (run: (tool: string) => Promise<Exchange>, label: string) => {
    const result = await run(firstTool);
    actions.select(result.seq);
    const note = explain(result);
    actions.say({
      did: `sent a deliberately broken request: ${label}.`,
      wire: `HTTP ${result.response.status}, ${note.response}.`,
      why: note.detail,
      spec: note.spec,
    });
  };

  return (
    <>
      <div className="stack">
        <span className="kick">§ 07 — Inspector</span>
        <h1 className="title">Read every message</h1>
        <p className="lead">
          Each message has three layers: the HTTP headers that gateways route on, the per-request metadata that replaced the old session, and the JSON-RPC
          body. Pick one from the timeline.
        </p>
      </div>

      <div className="inspector">
        <div className="stack" style={{ gap: 8 }}>
          <span className="kick">Timeline · {log.length}</span>
          <div className="timeline" role="listbox" aria-label="Messages">
            {log.length === 0 ? <p className="hint" style={{ padding: 12 }}>No messages yet.</p> : null}
            {[...log].reverse().map((e) => (
              <button
                key={e.seq}
                type="button"
                role="option"
                aria-selected={e.seq === exchange?.seq}
                aria-current={e.seq === exchange?.seq}
                onClick={() => actions.select(e.seq)}
              >
                <span className="status">#{e.seq}</span>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.method}</span>
                <span className={e.kind === "ok" ? "status" : "err"}>{e.response.status || "—"}</span>
              </button>
            ))}
          </div>
        </div>

        {exchange ? <Detail exchange={exchange} /> : <p className="hint">Messages show up here as soon as anything talks to a server.</p>}
      </div>

      <section className="card soft stack" style={{ gap: 12 }} aria-labelledby="break-title">
        <span id="break-title" className="kick accent">
          Break-it round
        </span>
        <p className="hint" style={{ fontSize: 14 }}>
          Send a broken request to your own server and read how it answers. Each one is a rule from the 2026-07-28 spec.
        </p>
        <div className="row">
          {BREAK_IT.map((c) => (
            <button key={c.id} type="button" className="opt" title={c.what} onClick={() => void breakIt(c.run, c.label)}>
              {c.label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function Detail({ exchange }: { exchange: Exchange }) {
  const note = explain(exchange);
  const body = exchange.request.body as { params?: { _meta?: unknown } } | string;
  const requestMeta = typeof body === "object" && body ? body.params?._meta : undefined;
  const result = resultOf(exchange);
  const error = errorOf(exchange);
  const resultMeta = result?._meta;
  const cache = result && "ttlMs" in result ? { ttlMs: result.ttlMs, cacheScope: result.cacheScope } : undefined;

  return (
    <article className="stack-lg" aria-label={`Message ${exchange.seq}`}>
      <div className="stack">
        <div className="row">
          <h2 className="section mono" style={{ fontSize: 20 }}>
            {exchange.method}
          </h2>
          <span className={`badge ${exchange.kind === "ok" ? "good" : "poor"}`}>
            HTTP {exchange.response.status || "—"} · {exchange.kind.replace("-", " ")}
          </span>
        </div>
        <p className="hint">
          #{exchange.seq} · {new Date(exchange.at).toLocaleTimeString()} · {exchange.durationMs} ms · server {exchange.server} · sent by the{" "}
          {exchange.origin === "host" ? "simulated host" : exchange.origin}
        </p>
        <p className="lead">{note.detail}</p>
        {error || note.cause ? (
          <div className="callout" role="note">
            {note.cause ? (
              <p style={{ margin: 0 }}>
                <strong>Likely cause:</strong> {note.cause}
              </p>
            ) : null}
            {note.fix ? (
              <p style={{ margin: "6px 0 0" }}>
                <strong>Fix:</strong> {note.fix}
              </p>
            ) : null}
          </div>
        ) : null}
        <a href={note.spec} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 600 }}>
          Read this in the spec →
        </a>
      </div>

      <section className="layer" aria-labelledby={`l1-${exchange.seq}`}>
        <span id={`l1-${exchange.seq}`} className="kick">
          1 · HTTP headers
        </span>
        <Headers title="POST /mcp" headers={exchange.request.headers} />
        <Headers title={`HTTP ${exchange.response.status}`} headers={exchange.response.headers} />
      </section>

      <section className="layer" aria-labelledby={`l2-${exchange.seq}`}>
        <span id={`l2-${exchange.seq}`} className="kick">
          2 · Per-request metadata
        </span>
        <p className="hint">Sent with every request instead of a session: protocol version, client identity, client capabilities.</p>
        {requestMeta ? <JsonView value={requestMeta} label="Request _meta" /> : <p className="callout">This request carried no _meta.</p>}
        {resultMeta || cache ? (
          <>
            <p className="hint">Returned with the result: server identity{cache ? ", and how long the client may cache it" : ""}.</p>
            <JsonView value={{ ...(resultMeta ? { _meta: resultMeta } : {}), ...cache }} label="Result metadata" />
          </>
        ) : null}
      </section>

      <section className="layer" aria-labelledby={`l3-${exchange.seq}`}>
        <span id={`l3-${exchange.seq}`} className="kick">
          3 · JSON-RPC body
        </span>
        <span className="lbl">Request</span>
        {typeof exchange.request.body === "string" ? <pre className="code">{exchange.request.raw}</pre> : <JsonView value={exchange.request.body} label="Request body" tall />}
        <span className="lbl">Response</span>
        {exchange.response.body === null ? <p className="hint">No body.</p> : <JsonView value={exchange.response.body} label="Response body" tall />}
      </section>
    </article>
  );
}

function Headers({ title, headers }: { title: string; headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  return (
    <dl className="headers" aria-label={title}>
      <dt style={{ color: "var(--ink-text)" }}>{title}</dt>
      <dd />
      {entries.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
      {entries.length === 0 ? (
        <>
          <dt style={{ color: "var(--ink-muted)" }}>(no headers)</dt>
          <dd />
        </>
      ) : null}
    </dl>
  );
}
