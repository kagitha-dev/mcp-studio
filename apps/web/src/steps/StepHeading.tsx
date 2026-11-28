import type { ReactNode } from "react";

export function StepHeading({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return (
    <div className="stack">
      <span className="kick">
        § {String(n).padStart(2, "0")} — Step {n} of 9
      </span>
      <h1 className="title">{title}</h1>
      {children ? <p className="lead">{children}</p> : null}
    </div>
  );
}

export function Challenge({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className={`challenge${done ? " done" : ""}`} role="status">
      <span className={`kick ${done ? "ok" : "accent"}`}>{done ? "✓ Challenge done" : "Challenge"}</span>
      <div style={{ fontSize: 14, lineHeight: 1.5 }}>{children}</div>
    </div>
  );
}
