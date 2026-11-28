import { actions, type Level } from "../state/studio";

const REPO = "https://github.com/kagitha-dev/mcp-studio";

const LEVELS: { level: Level; kick: string; title: string; body: string; go: string; primary?: boolean }[] = [
  { level: "new", kick: "Full guidance", title: "New to MCP", body: "Start from zero. Use a tool, then build one, with the coach explaining each step.", go: "Start here →", primary: true },
  { level: "theory", kick: "Skip the concepts", title: "I know the theory", body: "Go straight to building your first tool. The coach stays one click away.", go: "Start building →" },
  { level: "old", kick: "What changed", title: "I built on the old spec", body: "See the old handshake and sessions beside today's self-contained requests.", go: "Show the difference →" },
];

export function Landing() {
  const start = (level: Level) => {
    actions.start(level);
    window.location.hash = "#/studio";
  };

  return (
    <div className="landing">
      <header className="site-header" style={{ padding: "16px 40px", gap: 24 }}>
        <a href="#/" className="wordmark" style={{ padding: 0 }}>
          <span className="serif" style={{ fontSize: 22 }}>
            kagitha.
          </span>
          <span className="kick">lab / mcp studio</span>
        </a>
        <nav className="row" style={{ gap: 28, fontSize: 14, flex: "1 1 300px" }} aria-label="Main">
          <a href="#learn" style={{ color: "var(--text)", textDecoration: "none", padding: "12px 0" }}>
            Learn
          </a>
          <a href="#palette" style={{ color: "var(--text)", textDecoration: "none", padding: "12px 0" }}>
            Palette
          </a>
          <a href="https://modelcontextprotocol.io/specification/2026-07-28" target="_blank" rel="noreferrer" style={{ color: "var(--text)", textDecoration: "none", padding: "12px 0" }}>
            Spec
          </a>
        </nav>
        <span className="kick ok">● live</span>
        <span className="kick">spec 2026-07-28</span>
        <a href={REPO} className="btn" target="_blank" rel="noreferrer">
          Star on GitHub
        </a>
      </header>

      <main>
        <section className="hero stack" style={{ gap: 18, maxWidth: 780 }}>
          <span className="kick">Interactive lab · free and open source</span>
          <h1>Learn MCP by building one.</h1>
          <p>
            Build a working MCP server in your browser. The studio explains every step and shows the real protocol messages as they travel between the AI
            app and your server.
          </p>
        </section>

        <section id="learn" className="stack" style={{ gap: 18 }} aria-labelledby="levels-title">
          <div className="section-head">
            <span className="kick">§ 01</span>
            <h2 id="levels-title" className="section" style={{ fontSize: 28 }}>
              Where are you starting from?
            </h2>
          </div>
          <div className="levels">
            {LEVELS.map((l) => (
              <button key={l.level} type="button" className={`level-card${l.primary ? " primary" : ""}`} onClick={() => start(l.level)}>
                <span className={`kick${l.primary ? " amber" : ""}`}>{l.kick}</span>
                <span className="serif">{l.title}</span>
                <span className="body">{l.body}</span>
                <span className="go">{l.go}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel-ink ink stack" style={{ padding: 28, gap: 20 }} aria-labelledby="stage-kick">
          <div className="row" style={{ gap: 14 }}>
            <span className="kick">§ 02</span>
            <span id="stage-kick" className="kick">
              The stage: always on screen
            </span>
          </div>
          <div className="stage-nodes">
            <div className="node">
              <span className="serif">Host</span>
              <small>AI app and model</small>
            </div>
            <div className="lane">
              <span className="chip req" style={{ left: "50%" }}>
                tools/call →
              </span>
            </div>
            <div className="node">
              <span className="serif">Client</span>
              <small>Speaks the protocol</small>
            </div>
            <div className="lane">
              <span className="chip res" style={{ left: "50%" }}>
                ← result
              </span>
            </div>
            <div className="node server">
              <span className="serif">Your server</span>
              <small>The part you build</small>
            </div>
          </div>
        </section>

        <section id="palette" className="features">
          <div>
            <span className="kick">§ 03</span>
            <h3>Build visually</h3>
            <p>Create tools from a form, or start from a file server, database or GitHub blueprint.</p>
          </div>
          <div>
            <span className="kick">§ 04</span>
            <h3>See every message</h3>
            <p>Test tools like API calls and read the JSON-RPC underneath, explained in plain language.</p>
          </div>
          <div>
            <span className="kick">§ 05</span>
            <h3>Take it with you</h3>
            <p>Connect to a real AI app, then export the server as Python or Java code.</p>
          </div>
        </section>

        <footer className="hint" style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
          MIT licensed ·{" "}
          <a href={REPO} target="_blank" rel="noreferrer">
            Source on GitHub
          </a>{" "}
          · Your projects stay in your browser.
        </footer>
      </main>
    </div>
  );
}
