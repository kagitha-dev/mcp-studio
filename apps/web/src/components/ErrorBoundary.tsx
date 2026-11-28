import { Component, type ReactNode } from "react";

/** Keeps a rendering bug from blanking the studio. The project is saved separately, so nothing is lost. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="landing">
        <main>
          <div className="card stack" style={{ gap: 12, maxWidth: 640 }} role="alert">
            <span className="kick accent">Something broke in the studio</span>
            <p className="lead">Your project is saved in this browser. Reload to carry on; if it happens again, please open an issue with the message below.</p>
            <pre className="code">{String(this.state.error.message)}</pre>
            <div className="row">
              <button type="button" className="btn primary" onClick={() => window.location.reload()}>
                Reload the studio
              </button>
              <a className="btn" href="https://github.com/kagitha-dev/mcp-studio/issues/new" target="_blank" rel="noreferrer">
                Report it
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
