import { useState } from "react";
import { MODEL_SCENARIOS } from "../lib/demo";
import { SPEC } from "../lib/spec";
import { useStore } from "../lib/store";
import { actions, studio } from "../state/studio";
import { Challenge, StepHeading } from "./StepHeading";

export function Step2BeTheModel() {
  const done = useStore(studio, (s) => s.completed.includes(2));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [solved, setSolved] = useState<boolean[]>(() => MODEL_SCENARIOS.map(() => false));
  const scenario = MODEL_SCENARIOS[index]!;
  const correct = picked === scenario.answer;

  const pick = (name: string) => {
    setPicked(name);
    const right = name === scenario.answer;
    if (right) {
      const next = solved.map((v, i) => (i === index ? true : v));
      setSolved(next);
      if (next.every(Boolean)) actions.complete(2);
    }
    actions.say({
      did: right ? `picked ${name === "none" ? "no tool" : name}. Right call.` : `picked ${name === "none" ? "no tool" : name}.`,
      wire: name === "none" ? "nothing would be sent: no tool, no request." : `the host would send tools/call with name "${name}".`,
      why: scenario.why,
      spec: SPEC.tools,
    });
  };

  const go = (i: number) => {
    setIndex(i);
    setPicked(null);
  };

  return (
    <>
      <StepHeading n={2} title="Be the model">
        A model never sees a server's code. It sees the user's message and a list of tool names and descriptions, and it has to choose. Now you choose.
      </StepHeading>

      <div className="row" role="tablist" aria-label="Scenarios">
        {MODEL_SCENARIOS.map((_, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === index} className={`opt${i === index ? " selected" : ""}`} onClick={() => go(i)}>
            {solved[i] ? "✓ " : ""}Request {i + 1}
          </button>
        ))}
      </div>

      <div className="stack" style={{ gap: 10 }}>
        <span className="kick">The user says</span>
        <div className="bubble user" style={{ alignSelf: "flex-start", maxWidth: "100%" }}>
          {scenario.user}
        </div>
      </div>

      <div className="stack" style={{ gap: 10 }}>
        <span className="kick">The tools you can see (this is everything)</span>
        <div className="toolcards">
          {scenario.tools.map((tool) => (
            <button
              key={tool.name}
              type="button"
              className={`toolcard${picked === tool.name ? (correct ? " right" : " wrong") : ""}`}
              onClick={() => pick(tool.name)}
              aria-pressed={picked === tool.name}
            >
              <span className="mono">{tool.name}</span>
              <span>{tool.description}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`opt${picked === "none" ? (correct ? " selected" : "") : ""}`}
          style={{ alignSelf: "flex-start", ...(picked === "none" && !correct ? { borderColor: "var(--accent)" } : {}) }}
          onClick={() => pick("none")}
          aria-pressed={picked === "none"}
        >
          No tool fits: answer without one
        </button>
      </div>

      {picked ? (
        <div className={`callout${correct ? " good" : ""}`} role="status">
          <strong>{correct ? "Yes. " : "Not quite. "}</strong>
          {correct ? scenario.why : "Read the descriptions again: which one actually promises to handle this request?"}
        </div>
      ) : null}

      <Challenge done={done}>Choose correctly for all three requests. Notice what made each choice possible: only the descriptions.</Challenge>
      <div className="row">
        {index < MODEL_SCENARIOS.length - 1 ? (
          <button type="button" className="btn" onClick={() => go(index + 1)}>
            Next request
          </button>
        ) : null}
        <button type="button" className="btn primary" onClick={() => actions.goToStep(3)}>
          Next: Build your first tool →
        </button>
      </div>
    </>
  );
}
