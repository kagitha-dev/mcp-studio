import { useState, type ReactNode } from "react";
import type { Exchange } from "../runtime/runtime";
import { Toolbox } from "./Shell";
import { identifier, MAX_INPUTS, type CourseInput } from "./state";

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

/** The rows where a tool's inputs are named. Used for the first tool and for ones added later. */
export function InputRows({ inputs, onChange, idPrefix = "input" }: { inputs: CourseInput[]; onChange: (inputs: CourseInput[]) => void; idPrefix?: string }) {
  const change = (index: number, patch: Partial<CourseInput>) => onChange(inputs.map((input, i) => (i === index ? { ...input, ...patch } : input)));
  return (
    <div className="c-stack-s">
      {inputs.map((input, index) => (
        <fieldset key={index} className="c-input-row">
          <legend className="sr-only">Input {index + 1}</legend>
          <div className="c-field">
            <label htmlFor={`${idPrefix}-name-${index}`}>Input name</label>
            <input id={`${idPrefix}-name-${index}`} className="c-input" value={input.name} onChange={(e) => change(index, { name: identifier(e.target.value) })} autoComplete="off" spellCheck={false} />
          </div>
          <div className="c-field">
            <label htmlFor={`${idPrefix}-type-${index}`}>It is a</label>
            <select id={`${idPrefix}-type-${index}`} className="c-input" value={input.type} onChange={(e) => change(index, { type: e.target.value as CourseInput["type"] })}>
              <option value="string">Text</option>
              <option value="number">Number</option>
            </select>
          </div>
          <div className="c-field">
            <label htmlFor={`${idPrefix}-example-${index}`}>An example</label>
            <input id={`${idPrefix}-example-${index}`} className="c-input" value={input.example} onChange={(e) => change(index, { example: e.target.value })} autoComplete="off" />
          </div>
          <button type="button" className="c-btn c-btn-quiet c-remove" onClick={() => onChange(inputs.filter((_, i) => i !== index))} aria-label={`Remove input ${input.name || index + 1}`}>
            Remove
          </button>
        </fieldset>
      ))}
      {inputs.length === 0 && <p className="c-hint">No inputs. That's fine: your tool will always give the same reply.</p>}
      {inputs.length < MAX_INPUTS && (
        <button type="button" className="c-btn c-btn-dashed" onClick={() => onChange([...inputs, { name: "", type: "string", example: "" }])}>
          Add another input
        </button>
      )}
    </div>
  );
}

/** Something to copy and paste, with a button that does the copying. */
export function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  };
  return (
    <div className="c-snippet">
      <div className="c-snippet-head">
        <span className="c-code-label">{label}</span>
        <button type="button" className="c-btn c-btn-quiet c-copy" onClick={copy} aria-live="polite">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="c-code">{text}</pre>
    </div>
  );
}
