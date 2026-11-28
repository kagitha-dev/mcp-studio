/**
 * Keeps the learner's server in its worker in step with the project draft.
 * When the tool definitions change, the studio re-fetches tools/list over the
 * wire, so every edit shows up on the stage as a real message.
 */
import { buildToolDefinition, parseProject, type ProjectIssue } from "@mcp-studio/core";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../lib/store";
import { learner } from "../runtime/instances";
import type { Origin } from "../runtime/runtime";
import { studio } from "./studio";

/** Loads the current draft (skipping the edit debounce) and calls a tool on it. */
export async function callLatest(name: string, args: Record<string, unknown>, origin: Origin = "tester") {
  const parsed = parseProject(studio.get().project);
  const runtime = learner();
  if (parsed.ok) await runtime.load(parsed.project, parsed.project.server.name);
  return runtime.send("tools/call", { name, arguments: args }, origin);
}

export function useLearnerSync(): ProjectIssue[] {
  const project = useStore(studio, (s) => s.project);
  const [issues, setIssues] = useState<ProjectIssue[]>([]);
  const lastDefinitions = useRef<string | null>(null);
  const discovered = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const parsed = parseProject(project);
      if (!parsed.ok) {
        setIssues(parsed.issues);
        return;
      }
      setIssues([]);
      const runtime = learner();
      await runtime.load(parsed.project, parsed.project.server.name);
      if (!discovered.current) {
        discovered.current = true;
        await runtime.send("server/discover", {}, "studio");
      }
      const definitions = JSON.stringify(parsed.project.tools.map(buildToolDefinition));
      if (definitions !== lastDefinitions.current) {
        const first = lastDefinitions.current === null;
        lastDefinitions.current = definitions;
        if (parsed.project.tools.length > 0 || !first) await runtime.send("tools/list", {}, "studio");
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [project]);

  return issues;
}
