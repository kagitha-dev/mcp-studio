import { BLUEPRINTS } from "../lib/blueprints";
import { useStore } from "../lib/store";
import { loadBlueprint } from "../state/palette";
import { actions, STEPS, studio } from "../state/studio";

const AVAILABLE = new Set([1, 2, 3, 4, 5, 6, 7]);

export function Rail() {
  const step = useStore(studio, (s) => s.step);
  const tab = useStore(studio, (s) => s.tab);
  const completed = useStore(studio, (s) => s.completed);
  const active = useStore(studio, (s) => s.blueprint?.id);

  return (
    <aside className="rail" aria-label="Journey and palette">
      <nav className="stack" style={{ gap: 2 }} aria-label="Your journey">
        <span className="kick" style={{ paddingBottom: 6 }}>
          Your journey
        </span>
        {STEPS.map((s) => {
          const done = completed.includes(s.n);
          const current = tab === "build" ? s.n === step : (tab === "test" && s.n === 6) || (tab === "inspect" && s.n === 7);
          return (
            <button
              key={s.n}
              type="button"
              className={`step-link${done && !current ? " done" : ""}`}
              aria-current={current ? "step" : undefined}
              onClick={() => actions.goToStep(s.n)}
            >
              <span aria-hidden="true">{done ? "✓" : `${s.n} ·`}</span>
              <span>{s.title}</span>
              {done ? <span className="sr-only">(done)</span> : null}
              {!AVAILABLE.has(s.n) ? <span className="later">SOON</span> : null}
            </button>
          );
        })}
      </nav>
      <div className="stack" style={{ gap: 8 }}>
        <span className="kick">Palette</span>
        {BLUEPRINTS.map((bp) => (
          <button
            key={bp.id}
            type="button"
            className={`opt${active === bp.id ? " selected" : ""}`}
            style={{ textAlign: "left" }}
            title={bp.summary}
            onClick={() => (active === bp.id ? actions.goToStep(5) : loadBlueprint(bp.id))}
          >
            {bp.title}
          </button>
        ))}
      </div>
    </aside>
  );
}
