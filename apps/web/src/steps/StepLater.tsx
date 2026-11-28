import { actions, STEPS } from "../state/studio";
import { StepHeading } from "./StepHeading";

const LATER: Record<number, { lead: string; coming: string[]; now: { label: string; go: () => void } }> = {
  5: {
    lead: "Working servers you can run, read and change: a file server, a database and a GitHub server, each annotated line by line.",
    coming: ["Database blueprint on SQLite in your browser", "File server on a virtual or granted folder", "GitHub server on the public API", "Resources and prompts in practice"],
    now: { label: "Load the Hello world blueprint from the palette on the left", go: () => actions.setTab("test") },
  },
  8: {
    lead: "Attach your server to a real AI app: a public URL from “Go live”, or one local command.",
    coming: ["One-click Go live URL", "Local runner command and config snippet", "Per-app connection instructions"],
    now: { label: "Test your tools in the meantime", go: () => actions.setTab("test") },
  },
  9: {
    lead: "Download the same server as a Python or Java project, then publish it to your GitHub and the gallery.",
    coming: ["Python export on the official SDK", "Java export on the official SDK", "Publish to GitHub and the remixable gallery"],
    now: { label: "Download your project file from Export code (top right)", go: () => actions.setTab("build") },
  },
};

export function StepLater({ n }: { n: number }) {
  const info = LATER[n];
  const title = STEPS.find((s) => s.n === n)?.title ?? "";
  if (!info) return null;
  return (
    <>
      <StepHeading n={n} title={title}>
        {info.lead}
      </StepHeading>
      <div className="card soft stack" style={{ gap: 10 }}>
        <span className="kick">Coming in a later release</span>
        <ul className="findings" style={{ fontSize: 14 }}>
          {info.coming.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={info.now.go}>
          {info.now.label}
        </button>
      </div>
    </>
  );
}
