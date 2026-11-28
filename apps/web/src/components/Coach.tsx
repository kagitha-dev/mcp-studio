import { useStore } from "../lib/store";
import { actions, studio, type CoachNote } from "../state/studio";

const DEFAULT_NOTE = {
  did: "opened the studio.",
  wire: "nothing yet. Every action you take will cross the stage below as a real message.",
  why: "MCP is easiest to learn by watching it. The stage shows the host, the client and your server.",
};

export function Coach() {
  const open = useStore(studio, (s) => s.coachOpen);
  const note: CoachNote = useStore(studio, (s) => s.coach) ?? DEFAULT_NOTE;

  if (!open) {
    return (
      <button type="button" className="btn coach-toggle" onClick={actions.toggleCoach} aria-expanded="false">
        Show coach
      </button>
    );
  }
  return (
    <section className="card coach stack" style={{ gap: 10 }} aria-labelledby="coach-title" aria-live="polite">
      <div className="row">
        <span id="coach-title" className="kick accent">
          Coach
        </span>
        <span className="spacer" />
        <button type="button" className="btn quiet" onClick={actions.toggleCoach} aria-expanded="true" style={{ minHeight: 32, fontSize: 13 }}>
          Hide
        </button>
      </div>
      <p>
        <strong>What you did:</strong> <span>{note.did}</span>
      </p>
      <p>
        <strong>On the wire:</strong> <span>{note.wire}</span>
      </p>
      <p>
        <strong>Why:</strong> <span>{note.why}</span>
      </p>
      {note.spec ? (
        <a href={note.spec} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 600, padding: "10px 0" }}>
          Read this in the spec →
        </a>
      ) : null}
    </section>
  );
}
