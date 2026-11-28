import { loadProject } from "@mcp-studio/core";
import helloWorld from "../../../../packages/core/examples/hello-world.json";
import { useStore } from "../lib/store";
import { actions, STEPS, studio } from "../state/studio";

const AVAILABLE = new Set([1, 2, 3, 4, 6, 7]);

export function Rail() {
  const step = useStore(studio, (s) => s.step);
  const tab = useStore(studio, (s) => s.tab);
  const completed = useStore(studio, (s) => s.completed);
  const toolCount = useStore(studio, (s) => s.project.tools.length);

  const loadHello = () => {
    if (toolCount > 0 && !window.confirm("Replace your current project with the Hello world blueprint?")) return;
    actions.replaceProject(loadProject(helloWorld));
    actions.say({
      did: "loaded the Hello world blueprint.",
      wire: "the studio reloaded your server and fetched tools/list again.",
      why: "Hello world is the smallest complete server: one tool, one resource, one prompt. Open the Test tab to call it.",
    });
  };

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
        <button type="button" className="opt" style={{ textAlign: "left" }} onClick={loadHello}>
          Hello world
        </button>
        {["File server", "Database", "GitHub"].map((name) => (
          <button key={name} type="button" className="opt" style={{ textAlign: "left" }} disabled title="Arrives with the palette release">
            {name} <span className="kick" style={{ fontSize: 10 }}>· soon</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
