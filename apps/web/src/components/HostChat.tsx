import { useEffect, useRef, useState, type FormEvent } from "react";
import type { HostScript } from "../lib/blueprints";
import { learner } from "../runtime/instances";
import { resultOf } from "../runtime/runtime";
import { actions } from "../state/studio";
import { callLatest } from "../state/sync";

type Line = { role: "user" | "assistant" | "thought" | "tool"; text: string };

/**
 * A simulated AI app talking to the learner's own server. The model is
 * scripted per blueprint, so it is free and predictable, and says so.
 */
export function HostChat({ intro, suggestions, plan }: { intro: string; suggestions: string[]; plan: (message: string) => HostScript }) {
  const [lines, setLines] = useState<Line[]>([{ role: "assistant", text: intro }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const listed = useRef(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const add = (line: Line) => setLines((l) => [...l, line]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setDraft("");
    add({ role: "user", text });
    if (!listed.current) {
      const list = await learner().send("tools/list", {}, "host");
      listed.current = true;
      add({ role: "thought", text: `host: fetched tools/list (${resultOf(list)?.tools?.length ?? 0} tools) for the model` });
    }
    const script = plan(text);
    const results: (Record<string, any> | undefined)[] = [];
    for (const step of script.steps) {
      add({ role: "thought", text: `model: ${step.thought}` });
      add({ role: "tool", text: `tools/call ${step.call.name} ${JSON.stringify(step.call.arguments)}` });
      const exchange = await callLatest(step.call.name, step.call.arguments, "host");
      const result = resultOf(exchange);
      results.push(result);
      if (!result || result.isError) break;
    }
    add({ role: "assistant", text: script.answer(results) });
    if (script.steps.length > 0) {
      actions.say({
        did: `asked “${text}”.`,
        wire: `${results.length} tools/call request${results.length === 1 ? "" : "s"}, each one complete on its own: no session ties them together.`,
        why: "The host keeps the conversation; your server just answers calls. That is why the same server can sit behind any AI app.",
      });
    }
    setBusy(false);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(draft);
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div ref={chatRef} className="chat" aria-live="polite" aria-label="Conversation with the simulated AI app">
        {lines.map((line, i) => (
          <div key={i} className={`bubble ${line.role}`} style={{ whiteSpace: "pre-wrap" }}>
            {line.text}
          </div>
        ))}
      </div>
      <form className="row" onSubmit={submit} style={{ flexWrap: "nowrap" }}>
        <label htmlFor="host-chat-input" className="sr-only">
          Message
        </label>
        <input id="host-chat-input" className="inp prose" value={draft} placeholder="Ask the simulated AI app" onChange={(e) => setDraft(e.target.value)} />
        <button className="btn inkfill" type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
      <div className="row">
        <span className="hint">Try:</span>
        {suggestions.map((s) => (
          <button key={s} type="button" className="opt" onClick={() => void ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
