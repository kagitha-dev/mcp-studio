import { useState } from "react";
import { useStore } from "../lib/store";
import { actions, studio, type Tab } from "../state/studio";
import { Modal } from "./Modal";

const TABS: { id: Tab; label: string }[] = [
  { id: "build", label: "Build" },
  { id: "test", label: "Test" },
  { id: "inspect", label: "Inspect" },
];

export function StudioHeader() {
  const tab = useStore(studio, (s) => s.tab);
  const name = useStore(studio, (s) => s.project.server.name);
  const [soon, setSoon] = useState<null | "export" | "live">(null);

  return (
    <header className="site-header">
      <a href="#/" className="wordmark" aria-label="kagitha. MCP Studio home">
        <span className="serif">kagitha.</span>
        <span className="kick">mcp studio</span>
      </a>
      <span className="mono" style={{ fontSize: 13, color: "var(--muted)" }} title="Your server's name">
        {name}
      </span>
      <div className="segmented" role="group" aria-label="Studio view">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => actions.setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginLeft: "auto", gap: 10 }}>
        <button type="button" className="btn" onClick={() => setSoon("export")}>
          Export code
        </button>
        <button type="button" className="btn primary" onClick={() => setSoon("live")}>
          Go live
        </button>
      </div>
      {soon ? <ComingSoon kind={soon} onClose={() => setSoon(null)} /> : null}
    </header>
  );
}

function ComingSoon({ kind, onClose }: { kind: "export" | "live"; onClose: () => void }) {
  const project = studio.get().project;
  const download = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.server.name}.mcp-studio.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Modal title={kind === "export" ? "Export code" : "Go live"} onClose={onClose}>
      {kind === "export" ? (
        <p className="lead">
          Python and Java export is coming in a later release. For now you can download the project file: it holds everything you built, and the
          exporters will read it.
        </p>
      ) : (
        <p className="lead">
          Going live gives your server a public URL you can paste into a real AI app. It is coming in a later release. Until then, your server runs here in
          your browser.
        </p>
      )}
      <div className="row">
        {kind === "export" ? (
          <button type="button" className="btn inkfill" onClick={download}>
            Download project file
          </button>
        ) : null}
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
