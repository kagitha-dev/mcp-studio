import { buildToolDefinition, loadProject, type ProjectIssue } from "@mcp-studio/core";
import { useMemo } from "react";
import { DEMO_PROJECT } from "../lib/demo";
import { useStore } from "../lib/store";
import { studio } from "../state/studio";
import { Coach } from "./Coach";
import { JsonView } from "./JsonView";

const DEMO_TOOLS = loadProject(DEMO_PROJECT).tools.map(buildToolDefinition);

export function SidePanel({ issues }: { issues: ProjectIssue[] }) {
  const tab = useStore(studio, (s) => s.tab);
  const step = useStore(studio, (s) => s.step);
  const tools = useStore(studio, (s) => s.project.tools);
  const index = useStore(studio, (s) => s.toolIndex);

  const { title, value, note } = useMemo(() => {
    if (tab === "build" && step <= 2) {
      return { title: "What the model sees · demo server", value: { tools: DEMO_TOOLS }, note: "The demo server's tools/list result. This is all the model knows." };
    }
    if (tab === "build" && step <= 4 && tools[index]) {
      try {
        return { title: "What the model sees", value: buildToolDefinition(tools[index]!), note: "Your tool's definition, as tools/list returns it. Updates as you type." };
      } catch {
        return { title: "What the model sees", value: null, note: "" };
      }
    }
    return {
      title: "What the model sees",
      value: { tools: tools.flatMap((t) => (safe(() => buildToolDefinition(t)) ?? [])) },
      note: "Your server's full tools/list result.",
    };
  }, [tab, step, tools, index]);

  const toolIssues = issues.filter((i) => i.path.startsWith(`tools.${index}`));

  return (
    <aside className="side" aria-label="What the model sees and coach">
      <div className="stack" style={{ gap: 8 }}>
        <span className="kick">{title}</span>
        {toolIssues.length > 0 && tab === "build" && step >= 3 ? (
          <ul className="issues" role="alert">
            {toolIssues.map((i) => (
              <li key={i.path + i.message}>{i.message}</li>
            ))}
            <li style={{ listStyle: "none", marginLeft: -16, marginTop: 6, color: "var(--muted)" }}>Your server keeps the last valid version until this is fixed.</li>
          </ul>
        ) : null}
        {value ? <JsonView value={value} label={title} tall /> : null}
        {note ? <p className="hint">{note}</p> : null}
      </div>
      <Coach />
    </aside>
  );
}

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
