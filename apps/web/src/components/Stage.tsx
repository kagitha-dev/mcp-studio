import { useEffect, useRef, useState } from "react";
import { explain } from "../lib/notes";
import { useStore } from "../lib/store";
import { errorOf, resultOf, wireLog, type Exchange } from "../runtime/runtime";
import { actions, studio } from "../state/studio";

interface Hop {
  lane: 1 | 2;
  forward: boolean;
  label: string;
  tone: "req" | "res" | "err";
  at: "start" | "end";
}

const HOP_MS = 650;

function hopsFor(exchange: Exchange): Omit<Hop, "at">[] {
  const params = (exchange.request.body as { params?: { name?: string; uri?: string } })?.params ?? {};
  const target = params.name ?? params.uri;
  const error = errorOf(exchange);
  const result = resultOf(exchange);
  const reply = error
    ? { label: `← error ${error.code}`, tone: "err" as const }
    : result?.isError
      ? { label: "← tool error", tone: "err" as const }
      : { label: `← result: ${result?.resultType ?? exchange.response.status}`, tone: "res" as const };
  const hops: Omit<Hop, "at">[] = [];
  if (exchange.origin === "host" && exchange.method === "tools/call") {
    hops.push({ lane: 1, forward: true, label: `model picks ${target} →`, tone: "req" });
  }
  hops.push({ lane: 2, forward: true, label: `${exchange.method}${target ? ` ${target}` : ""} →`, tone: "req" });
  hops.push({ lane: 2, forward: false, ...reply });
  if (exchange.origin === "host" && exchange.method === "tools/call") {
    hops.push({ lane: 1, forward: false, label: "← content for the model", tone: reply.tone });
  }
  return hops;
}

function useStageAnimation() {
  const log = useStore(wireLog, (l) => l);
  const [hop, setHop] = useState<Hop | null>(null);
  const [pulse, setPulse] = useState<"server" | "host" | null>(null);
  const queue = useRef<Omit<Hop, "at">[]>([]);
  const seen = useRef(log.at(-1)?.seq ?? 0);
  const running = useRef(false);

  useEffect(() => {
    const fresh = log.filter((e) => e.seq > seen.current);
    if (fresh.length === 0) return;
    seen.current = fresh.at(-1)!.seq;
    // If many messages arrive at once, only animate the latest one.
    const toPlay = fresh.length > 2 ? fresh.slice(-1) : fresh;
    queue.current.push(...toPlay.flatMap(hopsFor));
    if (running.current) return;
    running.current = true;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = () => {
      const item = queue.current.shift();
      if (!item) {
        running.current = false;
        setHop(null);
        setPulse(null);
        return;
      }
      setHop({ ...item, at: reduced ? "end" : "start" });
      requestAnimationFrame(() => requestAnimationFrame(() => setHop({ ...item, at: "end" })));
      window.setTimeout(() => {
        setPulse(item.lane === 2 && item.forward ? "server" : item.lane === 1 && !item.forward ? "host" : null);
        next();
      }, reduced ? 400 : HOP_MS);
    };
    next();
  }, [log]);

  return { hop, pulse };
}

export function Stage() {
  const log = useStore(wireLog, (l) => l);
  const selected = useStore(studio, (s) => s.selected);
  const toolCount = useStore(studio, (s) => s.project.tools.length);
  const learnerName = useStore(studio, (s) => s.project.server.name);
  const { hop, pulse } = useStageAnimation();

  const latest = log.at(-1);
  const serverName = latest?.server === "demo-weather" ? "demo-weather" : learnerName;
  const serverNote =
    latest?.server === "demo-weather" ? "Demo server, running in your browser" : `${toolCount} tool${toolCount === 1 ? "" : "s"}, running in your browser`;
  const recent = log.slice(-6);

  const chip = (lane: 1 | 2) => {
    if (!hop || hop.lane !== lane) return null;
    // Travel edge to edge, but keep the chip inside its lane whatever its length.
    const atRight = hop.at === "start" ? !hop.forward : hop.forward;
    const style = atRight ? { left: "100%", transform: "translate(-100%, -50%)" } : { left: "0%", transform: "translate(0, -50%)" };
    return (
      <span className={`chip ${hop.tone}`} style={style} aria-hidden="true">
        {hop.label}
      </span>
    );
  };

  return (
    <section className="stage ink" aria-labelledby="stage-title">
      <div className="row" style={{ gap: 14, alignItems: "baseline" }}>
        <span id="stage-title" className="kick amber">
          The stage
        </span>
        <span style={{ fontSize: 13, color: "var(--ink-muted)" }}>Live messages between the AI app and your server</span>
        <span className="spacer" />
        <button type="button" className="btn quiet" style={{ minHeight: 36, fontSize: 13 }} onClick={() => actions.setTab("inspect")}>
          Open inspector →
        </button>
      </div>
      <div className="stage-nodes">
        <div className={`node${pulse === "host" ? " pulse" : ""}`}>
          <span className="serif">Host</span>
          <small>Simulated AI app and model</small>
        </div>
        <div className="lane">{chip(1)}</div>
        <div className="node">
          <span className="serif">Client</span>
          <small>Speaks MCP 2026-07-28</small>
        </div>
        <div className="lane">{chip(2)}</div>
        <div className={`node server${pulse === "server" ? " pulse" : ""}`}>
          <span className="serif">{serverName}</span>
          <small>{serverNote}</small>
        </div>
      </div>
      <div className="wire" role="list" aria-label="Wire log, most recent last">
        {recent.length === 0 ? (
          <div className="wire-empty">No messages yet. Messages appear here as soon as anything talks to a server.</div>
        ) : (
          recent.flatMap((exchange) => {
            const note = explain(exchange);
            const bad = exchange.kind !== "ok";
            const current = selected === exchange.seq;
            return [
              <button
                role="listitem"
                key={`${exchange.seq}-out`}
                type="button"
                className="wire-row"
                aria-current={current}
                onClick={() => actions.inspect(exchange.seq)}
                title="Open in the inspector"
              >
                <span className="dir-out">→</span>
                <span className="m">{exchange.method}</span>
                <span className="note">{note.request}</span>
                <span>{exchange.server === "demo-weather" ? "demo" : ""}</span>
              </button>,
              <button
                role="listitem"
                key={`${exchange.seq}-in`}
                type="button"
                className={`wire-row${bad ? " error" : ""}`}
                aria-current={current}
                onClick={() => actions.inspect(exchange.seq)}
                title="Open in the inspector"
              >
                <span className="dir-in">←</span>
                <span className="m">{bad ? `${exchange.response.status || "—"} ${exchange.kind.replace("-", " ")}` : "result"}</span>
                <span className="note">{note.response}</span>
                <span>{exchange.durationMs} ms</span>
              </button>,
            ];
          })
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {latest ? `${latest.method}: ${explain(latest).response}` : ""}
      </p>
    </section>
  );
}
