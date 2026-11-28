import { useStore } from "../lib/store";
import { AppBubble, Shell, Toolbox } from "./Shell";
import { course, DONE_STEP } from "./state";

export function Welcome() {
  const step = useStore(course, (s) => s.step);
  const started = step > 1;
  const finished = step >= DONE_STEP;

  return (
    <Shell chapter={null}>
      <div className="c-welcome">
        <div className="c-welcome-art" aria-hidden="true">
          <AppBubble size={84} />
          <Toolbox size={84} />
        </div>
        <h1 className="c-title c-title-xl">Learn MCP by building it</h1>
        <p className="c-lead">
          MCP is how AI apps get new abilities, like checking the weather or reading your files. You'll build each piece yourself, one small step at a
          time. No setup, and no experience needed.
        </p>
        <a className="c-btn c-btn-primary" href="#/learn">
          {finished ? "Open my server" : started ? "Carry on where I left off" : "Start chapter 1"}
        </a>
        <p className="c-hint">About 5 minutes. It all runs in this browser tab.</p>

        <ol className="c-plan">
          <li className="c-plan-item">
            <span className="c-plan-n">1</span>
            <div>
              <strong>Build a server</strong>
              <span>The helper that does something useful.</span>
            </div>
          </li>
          <li className="c-plan-item later">
            <span className="c-plan-n">2</span>
            <div>
              <strong>Build a client</strong>
              <span>The messenger that talks to your server.</span>
            </div>
            <em>Coming soon</em>
          </li>
          <li className="c-plan-item later">
            <span className="c-plan-n">3</span>
            <div>
              <strong>Build a host</strong>
              <span>The AI app that puts it all to work.</span>
            </div>
            <em>Coming soon</em>
          </li>
        </ol>
      </div>
    </Shell>
  );
}
