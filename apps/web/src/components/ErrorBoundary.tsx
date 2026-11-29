import { Component, type ReactNode } from "react";

/** Keeps a rendering bug from blanking the page. Progress is saved separately, so nothing is lost. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="course">
        <main className="c-main">
          <section className="c-card" role="alert">
            <div className="c-stack-s">
              <h1 className="c-title">Something broke</h1>
              <p className="c-lead">Your progress is saved in this browser. Reload to carry on. If it happens again, please report it with the message below.</p>
            </div>
            <pre className="c-code">{String(this.state.error.message)}</pre>
            <div className="c-nav">
              <button type="button" className="c-btn c-btn-primary" onClick={() => window.location.reload()}>
                Reload
              </button>
              <a className="c-btn c-btn-quiet c-btn-outline" href="https://github.com/kagitha-dev/mcp-studio/issues/new" target="_blank" rel="noreferrer">
                Report it
              </a>
            </div>
          </section>
        </main>
      </div>
    );
  }
}
