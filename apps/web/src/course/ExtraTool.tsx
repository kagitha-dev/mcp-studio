/** Add another tool: the four things from chapter 1, on one screen, for a learner who has done them once. */
import { useRef, useState } from "react";
import { useStore } from "../lib/store";
import { learner } from "../runtime/instances";
import { errorOf, resultOf } from "../runtime/runtime";
import { Shell, Toolbox } from "./Shell";
import { MAX_OWN_TOOLS, allTools, buildProject, clientUnlocked, course, identifier, ownTools, previewReply, toArguments, toolProblem, update, type CourseState, type CourseTool } from "./state";
import { InputRows } from "./ui";

const STARTER: CourseTool = {
  name: "say_goodbye",
  description: "Says goodbye to a person by name. Use when the user is leaving or asks to say goodbye to someone.",
  inputs: [{ name: "name", type: "string", example: "Meera" }],
  reply: "Goodbye, {{name}}! See you soon.",
  ask: "Meera is heading home. Say goodbye to her.",
};

/** `#/tool` adds a new tool. `#/tool/1` changes the first tool added after chapter 1, and so on. */
function editingIndex(): number | null {
  const match = /^#\/tool\/(\d+)/.exec(window.location.hash);
  return match ? Number(match[1]) - 1 : null;
}

export function ExtraTool() {
  const state = useStore(course, (s) => s);
  if (!clientUnlocked(state)) {
    return (
      <Shell chapter={null} part="server">
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your server first</h1>
            <p className="c-lead">You add a second tool to a server you already have. Finish chapter 1, then come back here.</p>
          </div>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href="#/learn">
              Go to chapter 1
            </a>
          </div>
        </section>
      </Shell>
    );
  }
  const index = editingIndex();
  const existing = index === null ? undefined : state.extraTools[index];
  if (existing?.kind || (index !== null && !existing) || (index === null && ownTools(state).length >= MAX_OWN_TOOLS)) {
    return (
      <Shell chapter={null} part="server">
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">{index === null ? "That's plenty of tools for now" : "That tool isn't here"}</h1>
            <p className="c-lead">{index === null ? `Your server has ${ownTools(state).length} tools of your own. Remove one to add a different one.` : "Go back to your server to see its tools."}</p>
          </div>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href="#/learn">
              Back to my server
            </a>
          </div>
        </section>
      </Shell>
    );
  }
  return (
    <Shell chapter={null} part="server">
      <Editor key={index ?? "new"} state={state} index={index} start={existing ?? STARTER} />
    </Shell>
  );
}

function Editor({ state, index, start }: { state: CourseState; index: number | null; start: CourseTool }) {
  const [tool, setTool] = useState<CourseTool>(start);
  const [values, setValues] = useState<Record<string, string>>({});
  const [nudge, setNudge] = useState<string | null>(null);
  const [tried, setTried] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const change = (patch: Partial<CourseTool>) => {
    setTool({ ...tool, ...patch });
    setTried(null);
  };
  // The other tools on the server: a new tool can't share a name with any of them.
  const others = allTools(state)
    .filter((_, i) => index === null || i !== index + 1)
    .map((other) => other.name);
  const issue = toolProblem(tool, others);
  const named = tool.inputs.filter((input) => input.name);

  const insert = (name: string) => {
    const el = box.current;
    const at = el ? el.selectionStart : tool.reply.length;
    const end = el ? el.selectionEnd : tool.reply.length;
    change({ reply: `${tool.reply.slice(0, at)}{{${name}}}${tool.reply.slice(end)}` });
  };

  const tryIt = async () => {
    setNudge(issue);
    if (issue) return;
    // A server with this tool in place of the saved one, so the learner can try it before keeping it.
    const rest = { ...state, extraTools: state.extraTools.filter((_, i) => i !== index) };
    const built = buildProject(rest, [tool]);
    if (!built.ok) return setTried({ ok: false, text: built.issues[0]?.message ?? "Something in this tool isn't valid yet." });
    setBusy(true);
    try {
      const runtime = learner();
      await runtime.load(built.project, state.serverName);
      const filled = Object.fromEntries(tool.inputs.map((input) => [input.name, values[input.name] ?? input.example]));
      const exchange = await runtime.send("tools/call", { name: tool.name, arguments: toArguments(tool.inputs, filled) }, "tester");
      const text = resultOf(exchange)?.content?.map((part: { text?: string }) => part.text ?? "").join("\n") ?? "";
      const ok = exchange.kind === "ok";
      setTried({ ok, text: ok ? text : text || errorOf(exchange)?.message || "Your server couldn't answer." });
    } catch (error) {
      setTried({ ok: false, text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setNudge(issue);
    if (issue) return;
    const saved = { ...tool, description: tool.description.trim(), ask: tool.ask.trim() };
    update({ extraTools: index === null ? [...state.extraTools, saved] : state.extraTools.map((other, i) => (i === index ? saved : other)) });
    window.location.hash = "#/learn";
  };

  return (
    <section className="c-card" aria-labelledby="tool-title">
      <div className="c-stack-s">
        <h1 id="tool-title" className="c-title">
          {index === null ? "Add another tool" : `Change ${start.name}`}
        </h1>
        <p className="c-lead">
          The same four things as your first tool: a name, what it does, what it needs, and what it replies. <strong>{state.serverName}</strong> will offer it next to <strong>{state.toolName}</strong>.
        </p>
      </div>

      <div className="c-field">
        <label htmlFor="extra-name">Tool name</label>
        <input id="extra-name" className="c-input" value={tool.name} onChange={(e) => change({ name: identifier(e.target.value) })} autoComplete="off" spellCheck={false} />
      </div>
      <div className="c-field">
        <label htmlFor="extra-description">What does it do?</label>
        <textarea id="extra-description" className="c-input" rows={2} value={tool.description} onChange={(e) => change({ description: e.target.value })} />
        <span className="c-hint">The model reads this to choose between your tools, so say when to use this one.</span>
      </div>
      <div className="c-field">
        <span className="c-field-label">What does it need to know?</span>
        <InputRows inputs={tool.inputs} onChange={(inputs) => change({ inputs })} idPrefix="extra-input" />
      </div>
      <div className="c-field">
        <label htmlFor="extra-reply">What should it say back?</label>
        <textarea id="extra-reply" ref={box} className="c-input" rows={2} value={tool.reply} onChange={(e) => change({ reply: e.target.value })} />
        {named.length > 0 && (
          <div className="c-chips">
            <span className="c-hint">Tap to drop an input into the reply:</span>
            {named.map((input) => (
              <button key={input.name} type="button" className="c-chip" onClick={() => insert(input.name)}>
                {input.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="c-preview" aria-live="polite">
        <span className="c-hint">{named.length > 0 ? "With your examples, it would reply:" : "It would reply:"}</span>
        <p className="c-bubble">{previewReply(tool) || "…"}</p>
      </div>
      <div className="c-field">
        <label htmlFor="extra-ask">What might a person type to get this tool?</label>
        <textarea id="extra-ask" className="c-input" rows={2} value={tool.ask} onChange={(e) => change({ ask: e.target.value })} />
        <span className="c-hint">Used in chapter 3, where you play the model and pick the right tool for each request.</span>
      </div>

      <div className="c-tryout">
        <span className="c-field-label">Try it before you add it</span>
        {named.map((input) => (
          <div className="c-field" key={input.name}>
            <label htmlFor={`try-${input.name}`}>{input.name}</label>
            <input id={`try-${input.name}`} className="c-input" inputMode={input.type === "number" ? "decimal" : undefined} value={values[input.name] ?? input.example} onChange={(e) => setValues({ ...values, [input.name]: e.target.value })} autoComplete="off" />
          </div>
        ))}
        <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void tryIt()}>
          {busy ? "Running…" : `Run ${tool.name || "it"}`}
        </button>
        <div aria-live="polite" className="c-stack-s">
          {tried && !tried.ok && (
            <p className="c-nudge" role="alert">
              {tried.text}
            </p>
          )}
          {tried?.ok && (
            <div className="c-answer">
              <Toolbox size={44} />
              <div className="c-stack-xs">
                <span className="c-hint">{state.serverName} replied:</span>
                <p className="c-bubble">{tried.text}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="c-nav">
        <a className="c-btn c-btn-quiet" href="#/learn">
          Cancel
        </a>
        <button type="button" className="c-btn c-btn-primary" onClick={save}>
          {index === null ? "Add it to my server" : "Save changes"}
        </button>
        {nudge && issue && (
          <span className="c-nudge" role="alert">
            {issue}
          </span>
        )}
      </div>
    </section>
  );
}
