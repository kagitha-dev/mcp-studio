import { useEffect, useRef, useState, type FormEvent } from "react";
import { planReply, SUGGESTIONS } from "../lib/demo";
import { SPEC } from "../lib/spec";
import { useStore } from "../lib/store";
import { demo } from "../runtime/instances";
import { resultOf } from "../runtime/runtime";
import { actions, studio } from "../state/studio";
import { Challenge, StepHeading } from "./StepHeading";

type Line = { role: "user" | "assistant" | "thought" | "tool"; text: string };

export function Step1UseFirst() {
  const done = useStore(studio, (s) => s.completed.includes(1));
  const [lines, setLines] = useState<Line[]>([
    { role: "assistant", text: "Hi! I'm a demo AI app. I'm connected to one MCP server with weather and time tools. Ask me something." },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const listed = useRef(false);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  const add = (line: Line) => setLines((l) => [...l, line]);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setDraft("");
    add({ role: "user", text });
    const runtime = demo();
    if (!listed.current) {
      const list = await runtime.send("tools/list", {}, "host");
      const count = resultOf(list)?.tools?.length ?? 0;
      listed.current = true;
      add({ role: "thought", text: `host: fetched tools/list (${count} tools) and handed the definitions to the model` });
    }
    const plan = planReply(text);
    add({ role: "thought", text: `model: ${plan.thought}` });
    if (plan.call) {
      add({ role: "tool", text: `tools/call ${plan.call.name} ${JSON.stringify(plan.call.arguments)}` });
      const exchange = await runtime.send("tools/call", plan.call, "host");
      const result = resultOf(exchange);
      const toolText = result?.content?.[0]?.text ?? "(no content)";
      add({ role: "thought", text: `host: gave the result to the model: "${toolText}"` });
      add({ role: "assistant", text: `Here's what I found: ${toolText}` });
      actions.complete(1);
      actions.say({
        did: `asked "${text}" and the model decided to call ${plan.call.name}.`,
        wire: `the client sent tools/call with arguments ${JSON.stringify(plan.call.arguments)}; the server answered with a result of type complete.`,
        why: "The host owns the conversation and the model; the client speaks MCP; the server only runs tools. Each hop is one self-contained request.",
        spec: SPEC.architecture,
      });
    } else {
      add({ role: "assistant", text: plan.reply ?? "" });
      actions.say({
        did: `asked "${text}".`,
        wire: listed.current ? "nothing new: the model chose not to call a tool, so no MCP message was sent." : "tools/list only.",
        why: "Servers offer tools; the model decides whether to use them. No tool call means no traffic to your server.",
        spec: SPEC.tools,
      });
    }
    setBusy(false);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(draft);
  };

  return (
    <>
      <StepHeading n={1} title="Use a tool before you build one">
        This chat is a simulated AI app (the host) connected to a small demo server. Ask it something and watch the request cross the stage below. The model
        here is scripted, so it costs nothing and always behaves the same way.
      </StepHeading>

      <div ref={chatRef} className="chat" aria-live="polite" aria-label="Conversation with the demo AI app">
        {lines.map((line, i) => (
          <div key={i} className={`bubble ${line.role}`}>
            {line.text}
          </div>
        ))}
      </div>

      <form className="row" onSubmit={submit} style={{ flexWrap: "nowrap" }}>
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <input id="chat-input" className="inp prose" value={draft} placeholder="Ask about the weather or the time in a city" onChange={(e) => setDraft(e.target.value)} />
        <button className="btn inkfill" type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
      <div className="row">
        <span className="hint">Try:</span>
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="opt" onClick={() => void ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <Challenge done={done}>Ask something that makes the model call a tool. Then click the tools/call row on the stage to see the real message.</Challenge>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => actions.goToStep(2)}>
          Next: Be the model →
        </button>
      </div>
    </>
  );
}
