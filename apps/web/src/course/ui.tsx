import { useState, type ReactNode } from "react";
import type { Exchange } from "../runtime/runtime";
import { Toolbox } from "./Shell";

/** "Step 2 of 5" with bars, and optionally the name of the thing being built. */
export function Progress({ step, total, label, icon }: { step: number; total: number; label?: string; icon?: ReactNode }) {
  return (
    <div className="c-progress">
      <span className="c-progress-label">
        Step {step} of {total}
      </span>
      <div className="c-bars" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < step ? "c-bar on" : "c-bar"} />
        ))}
      </div>
      {label && (
        <span className="c-sofar">
          {icon ?? <Toolbox size={26} />}
          {label}
        </span>
      )}
    </div>
  );
}

/** One screen: a title, a sentence or two, one thing to do, and Back / Next. */
export function StepCard({ title, lead, next, onBack, onNext, blocker, children }: { title: string; lead: ReactNode; next?: string; onBack?: () => void; onNext: () => void; blocker: () => string | null; children: ReactNode }) {
  const [nudge, setNudge] = useState<string | null>(null);
  const forward = () => {
    const issue = blocker();
    setNudge(issue);
    if (!issue) onNext();
  };
  return (
    <section className="c-card" aria-labelledby="step-title">
      <div className="c-stack-s">
        <h1 id="step-title" className="c-title">
          {title}
        </h1>
        <p className="c-lead">{lead}</p>
      </div>
      {children}
      <div className="c-nav">
        {onBack && (
          <button type="button" className="c-btn c-btn-quiet" onClick={onBack}>
            Back
          </button>
        )}
        {next && (
          <button type="button" className="c-btn c-btn-primary" onClick={forward}>
            {next}
          </button>
        )}
        {/* The reminder goes away as soon as the learner has done the thing. */}
        {nudge && blocker() && (
          <span className="c-nudge" role="alert">
            {blocker()}
          </span>
        )}
      </div>
    </section>
  );
}

/** The actual request and response, closed until the learner asks. */
export function RealMessages({ exchange, note }: { exchange: Exchange; note: string }) {
  return (
    <details className="c-details">
      <summary>Curious? See the real messages</summary>
      <p className="c-hint">{note}</p>
      <span className="c-code-label">Sent to your server</span>
      <pre className="c-code">{JSON.stringify(exchange.request.body, null, 2)}</pre>
      <span className="c-code-label">What it sent back</span>
      <pre className="c-code">{JSON.stringify(exchange.response.body, null, 2)}</pre>
    </details>
  );
}

/** Clears everything the learner made. Asks once more before doing it. */
export function StartOver({ label, onDone }: { label: string; onDone: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <button type="button" className="c-btn c-btn-quiet" onClick={() => (sure ? onDone() : setSure(true))} onBlur={() => setSure(false)}>
      {sure ? "This clears everything. Click again to confirm" : label}
    </button>
  );
}
