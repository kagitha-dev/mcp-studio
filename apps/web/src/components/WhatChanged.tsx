import { explain } from "../lib/notes";
import { SPEC } from "../lib/spec";
import { learner } from "../runtime/instances";
import { actions } from "../state/studio";
import { BREAK_IT } from "./BreakIt";

const OLD = [
  "POST initialize: protocol version, client capabilities",
  "Server replies and returns an Mcp-Session-Id header",
  "POST notifications/initialized",
  "Every later request carries Mcp-Session-Id; the server remembers the session",
  "GET opens a long-lived SSE stream for server-to-client requests",
];

const NEW = [
  "No handshake. Optionally call server/discover for versions and capabilities",
  "Every request carries protocolVersion and clientCapabilities in params._meta",
  "Every POST carries MCP-Protocol-Version, Mcp-Method and, for named calls, Mcp-Name",
  "Results carry resultType; lists carry ttlMs and cacheScope",
  "Server needs input mid-call? It returns input_required and the client retries",
];

/** The lens for developers who built on the 2025 handshake-and-session model. */
export function WhatChanged() {
  const tryOld = async () => {
    const legacy = BREAK_IT.find((c) => c.id === "legacy")!;
    const exchange = await legacy.run("");
    actions.select(exchange.seq);
    const note = explain(exchange);
    actions.say({
      did: "sent an old-style initialize request to your server.",
      wire: `HTTP ${exchange.response.status}: ${note.response}.`,
      why: "A 2026-07-28 server has no handshake and requires the new headers, so a legacy client is turned away at the door with a clear error.",
      spec: SPEC.changelog,
    });
  };
  const tryNew = async () => {
    const exchange = await learner().send("server/discover", {}, "studio");
    actions.select(exchange.seq);
    actions.say({
      did: "sent a modern server/discover request.",
      wire: "one self-contained POST; the result lists supported versions, capabilities and the server's name.",
      why: "Any request can land on any server instance, because nothing depends on a previous request.",
      spec: SPEC.discover,
    });
  };

  return (
    <section className="card stack" style={{ gap: 14 }} aria-labelledby="wc-title">
      <div className="row">
        <span className="kick accent">What changed in 2026-07-28</span>
        <span className="spacer" />
        <button type="button" className="btn quiet" style={{ minHeight: 32, fontSize: 13 }} onClick={() => actions.setWhatChanged(false)}>
          Hide
        </button>
      </div>
      <h2 id="wc-title" className="section">
        From sessions to self-contained requests
      </h2>
      <div className="compare">
        <div className="stack old" style={{ gap: 8 }}>
          <h3>
            Before <span className="kick">2025-11-25 and earlier</span>
          </h3>
          <ol>
            {OLD.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <h3>
            Now <span className="kick ok">2026-07-28</span>
          </h3>
          <ol>
            {NEW.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
      </div>
      <p className="hint" style={{ fontSize: 14 }}>
        Also deprecated: Roots, Sampling, Logging and the old HTTP+SSE transport. Tasks moved to an official extension.{" "}
        <a href={SPEC.changelog} target="_blank" rel="noreferrer">
          Full changelog
        </a>
      </p>
      <div className="row">
        <button type="button" className="btn" onClick={() => void tryOld()}>
          Send the old handshake to my server
        </button>
        <button type="button" className="btn inkfill" onClick={() => void tryNew()}>
          Send a modern request
        </button>
      </div>
    </section>
  );
}
