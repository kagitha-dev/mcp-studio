import { useEffect, useState } from "react";
import { HostChat } from "../components/HostChat";
import { BLUEPRINTS, blueprint, type Blueprint, type BlueprintId, type WalkTask } from "../lib/blueprints";
import { coachForExchange } from "../lib/coach";
import { useStore } from "../lib/store";
import { wireLog } from "../runtime/runtime";
import { canGrantFolder, grantFolder, loadBlueprint, resetDatabase, runtimeSettings, setGithubToken, useSampleFiles } from "../state/palette";
import { actions, studio } from "../state/studio";
import { callLatest } from "../state/sync";
import { Challenge, StepHeading } from "./StepHeading";

const KIND_LABEL: Record<WalkTask["kind"], string> = { run: "Run", watch: "Watch", extend: "Extend", fix: "Fix" };

export function Step5Palette() {
  const active = useStore(studio, (s) => s.blueprint);
  const done = useStore(studio, (s) => s.completed.includes(5));

  return (
    <>
      <StepHeading n={5} title="Open the palette">
        Real servers, ready to run. Load one, watch a model use it, then change it and fix what's broken. Each runs entirely in your browser.
      </StepHeading>

      <div className="toolcards" role="list" aria-label="Blueprints">
        {BLUEPRINTS.map((bp) => (
          <BlueprintCard key={bp.id} bp={bp} active={active?.id === bp.id} />
        ))}
      </div>

      {active ? <Walkthrough key={active.id} id={active.id} sinceSeq={active.sinceSeq} /> : <p className="hint">Load a blueprint to start its walkthrough.</p>}

      <Challenge done={done}>Finish all four tasks of any blueprint.</Challenge>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => actions.goToStep(6)}>
          Next: Test →
        </button>
      </div>
    </>
  );
}

function BlueprintCard({ bp, active }: { bp: Blueprint; active: boolean }) {
  const tools = (bp.project.tools ?? []).map((t) => t.name);
  return (
    <div role="listitem" className={`toolcard${active ? " right" : ""}`} style={{ gap: 8 }}>
      <span className="serif" style={{ fontSize: 20 }}>
        {bp.title}
      </span>
      <span>{bp.summary}</span>
      <span className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>
        {tools.join(" · ")}
      </span>
      <span style={{ fontSize: 12, color: "var(--muted)" }}>Teaches: {bp.teaches.join(", ")}</span>
      <div className="row" style={{ marginTop: "auto" }}>
        <button type="button" className={`btn${active ? "" : " inkfill"}`} onClick={() => loadBlueprint(bp.id)}>
          {active ? "Reload" : "Load blueprint"}
        </button>
        {active ? <span className="badge good">● loaded</span> : null}
      </div>
    </div>
  );
}

function Walkthrough({ id, sinceSeq }: { id: BlueprintId; sinceSeq: number }) {
  const bp = blueprint(id);
  const log = useStore(wireLog, (l) => l);
  const project = useStore(studio, (s) => s.project);
  const ctx = { log: log.filter((e) => e.seq > sinceSeq && e.server !== "demo-weather"), project };
  const states = bp.tasks.map((t) => t.check(ctx));
  const allDone = states.every(Boolean);

  useEffect(() => {
    if (allDone) actions.complete(5);
  }, [allDone]);

  const help = async (task: WalkTask) => {
    const helper = task.helper!;
    if (helper.tool) {
      const existing = studio.get().project.tools.findIndex((t) => t.name === helper.tool!.name);
      if (existing >= 0) actions.selectTool(existing);
      else actions.addTool(helper.tool);
      actions.say({
        did: `added ${helper.tool.name} from the walkthrough.`,
        wire: "after a moment, tools/list includes it, unless the project has an issue to fix first.",
        why: task.hint,
      });
      actions.goToStep(3);
    } else if (helper.call) {
      const exchange = await callLatest(helper.call.name, helper.call.arguments, "tester");
      actions.say(coachForExchange(exchange, `ran ${helper.call.name} with ${JSON.stringify(helper.call.arguments)}.`));
    }
  };

  return (
    <section className="stack-lg" aria-labelledby="walk-title">
      <div className="section-head">
        <span className="kick">Walkthrough</span>
        <h2 id="walk-title" className="section">
          {bp.title}
        </h2>
      </div>
      <p className="hint" style={{ fontSize: 14 }}>
        {bp.runsWhere}
      </p>

      <RuntimeControls id={id} />

      <ol className="stack" style={{ gap: 10, margin: 0, padding: 0, listStyle: "none" }}>
        {bp.tasks.map((task, i) => (
          <li key={task.id} className={`challenge${states[i] ? " done" : ""}`}>
            <span className={`kick ${states[i] ? "ok" : "accent"}`}>
              {states[i] ? "✓ " : ""}
              {i + 1} · {KIND_LABEL[task.kind]}
            </span>
            <strong style={{ fontSize: 15 }}>{task.title}</strong>
            <span className="hint" style={{ fontSize: 14 }}>
              {task.hint}
            </span>
            <div className="row">
              {task.kind === "run" ? (
                <button type="button" className="btn" onClick={() => actions.setTab("test")}>
                  Open the tester
                </button>
              ) : null}
              {task.helper ? (
                <button type="button" className="btn" onClick={() => void help(task)}>
                  {task.helper.label}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      <div className="stack" style={{ gap: 8 }}>
        <span className="kick">Simulated chat · scripted model, connected to your server</span>
        <HostChat
          key={id}
          intro={`I'm a demo AI app connected to your ${bp.title.toLowerCase()} server. My model is scripted, so stick to questions like the suggestions.`}
          suggestions={bp.suggestions}
          plan={bp.plan}
        />
      </div>
    </section>
  );
}

function RuntimeControls({ id }: { id: BlueprintId }) {
  const settings = useStore(runtimeSettings, (s) => s);
  const [token, setToken] = useState(settings.githubToken);
  const [error, setError] = useState<string | null>(null);

  if (id === "database") {
    return (
      <div className="row">
        <button type="button" className="btn" onClick={() => void resetDatabase()}>
          Reset sample data
        </button>
        <span className="hint">8 customers, 8 products, 20 orders. Read the schema as a resource in the Test tab.</span>
      </div>
    );
  }
  if (id === "files") {
    return (
      <div className="row">
        <span className="hint">
          Folder: <strong>{settings.folderName ?? "sample files"}</strong>
        </span>
        {canGrantFolder() ? (
          <button
            type="button"
            className="btn"
            onClick={() =>
              grantFolder().catch((e: Error) => {
                if (e.name !== "AbortError") setError(e.message);
              })
            }
          >
            Use a real folder (read-only)
          </button>
        ) : (
          <span className="hint">This browser can't share a folder; Chrome and Edge can.</span>
        )}
        {settings.folderName ? (
          <button type="button" className="btn quiet" onClick={() => void useSampleFiles()}>
            Back to sample files
          </button>
        ) : null}
        {error ? (
          <span className="hint" style={{ color: "var(--accent)" }}>
            {error}
          </span>
        ) : null}
      </div>
    );
  }
  if (id === "github") {
    return (
      <form
        className="card soft stack"
        style={{ gap: 8, padding: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void setGithubToken(token.trim());
        }}
      >
        <label className="lbl" htmlFor="gh-token">
          GitHub token (optional, for create_issue)
        </label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="gh-token" className="inp" type="password" autoComplete="off" value={token} placeholder="github_pat_…" onChange={(e) => setToken(e.target.value)} />
          <button type="submit" className="btn">
            {settings.githubToken ? "Update" : "Use token"}
          </button>
          {settings.githubToken ? (
            <button
              type="button"
              className="btn quiet"
              onClick={() => {
                setToken("");
                void setGithubToken("");
              }}
            >
              Forget
            </button>
          ) : null}
        </div>
        <p className="hint">
          Kept in this browser tab only and sent straight to api.github.com as a header. It never goes into your project file, and the model never sees it. Use a
          fine-grained token limited to one test repository with Issues: read and write.
        </p>
      </form>
    );
  }
  return null;
}
