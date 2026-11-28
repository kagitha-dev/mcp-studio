import { useRef, useState, type ReactNode } from "react";
import { useStore } from "../lib/store";
import { learner } from "../runtime/instances";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { downloadZip, exportFiles, LANGUAGES, type Language } from "./exportCode";
import { AppBubble, Arrow, Shell, Toolbox } from "./Shell";
import {
  buildProject,
  CHAPTER_1_STEPS,
  course,
  DONE_STEP,
  goTo,
  identifier,
  MAX_INPUTS,
  previewReply,
  problem,
  serverSlug,
  startOver,
  toArguments,
  update,
  type CourseInput,
  type CourseState,
} from "./state";

export function Chapter1() {
  const state = useStore(course, (s) => s);
  if (state.step >= DONE_STEP) {
    return (
      <Shell chapter={1}>
        <Done state={state} />
      </Shell>
    );
  }
  return (
    <Shell chapter={1}>
      <div className="c-progress">
        <span className="c-progress-label">
          Step {state.step} of {CHAPTER_1_STEPS}
        </span>
        <div className="c-bars" aria-hidden="true">
          {Array.from({ length: CHAPTER_1_STEPS }, (_, i) => (
            <span key={i} className={i < state.step ? "c-bar on" : "c-bar"} />
          ))}
        </div>
        {state.step > 1 && (
          <span className="c-sofar">
            <Toolbox size={26} />
            {state.serverName}
          </span>
        )}
      </div>
      {state.step === 1 && <NameStep state={state} />}
      {state.step === 2 && <ToolStep state={state} />}
      {state.step === 3 && <InputsStep state={state} />}
      {state.step === 4 && <ReplyStep state={state} />}
      {state.step === 5 && <RunStep state={state} />}
    </Shell>
  );
}

/** One screen: a title, a sentence or two, one thing to do, and Back / Next. */
function Step({ state, title, lead, next, canFinish = true, children }: { state: CourseState; title: string; lead: ReactNode; next: string; canFinish?: boolean; children: ReactNode }) {
  const [nudge, setNudge] = useState<string | null>(null);
  const forward = () => {
    const issue = problem(state, state.step);
    setNudge(issue);
    if (!issue) goTo(state.step + 1);
  };
  return (
    <section className="c-card" aria-labelledby="step-title">
      <div className="c-stack-s">
        <h1 id="step-title" className="c-title">
          {title}
        </h1>
        <p className="c-lead">{lead}</p>
      </div>
      {children}
      <div className="c-nav">
        {state.step > 1 && (
          <button type="button" className="c-btn c-btn-quiet" onClick={() => goTo(state.step - 1)}>
            Back
          </button>
        )}
        {canFinish && (
          <button type="button" className="c-btn c-btn-primary" onClick={forward}>
            {next}
          </button>
        )}
        {nudge && (
          <span className="c-nudge" role="alert">
            {nudge}
          </span>
        )}
      </div>
    </section>
  );
}

function NameStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Let's build your first server"
      lead={
        <>
          An AI app can only talk. It can't check the weather or look up your orders on its own. A <strong>server</strong> is a little helper that can.
        </>
      }
      next="Next: add a tool"
    >
      <div className="c-picture">
        <div className="c-picture-side">
          <AppBubble />
          <strong>An AI app</strong>
          <span>"Is it raining in Pune?"</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Toolbox />
          <strong>Your server</strong>
          <span>"Yes, light rain, 24°C"</span>
        </div>
      </div>
      <div className="c-field">
        <label htmlFor="server-name">What should we call yours?</label>
        <input id="server-name" className="c-input" value={state.serverName} onChange={(e) => update({ serverName: serverSlug(e.target.value) })} autoComplete="off" spellCheck={false} />
        <span className="c-hint">Anything you like. You can change it later.</span>
      </div>
    </Step>
  );
}

function ToolStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Teach it one skill"
      lead={
        <>
          A skill your server has is called a <strong>tool</strong>. Each tool does one job. Yours will say hello to someone. Change it if you like.
        </>
      }
      next="Next: what it needs"
    >
      <div className="c-field">
        <label htmlFor="tool-name">Tool name</label>
        <input id="tool-name" className="c-input" value={state.toolName} onChange={(e) => update({ toolName: identifier(e.target.value) })} autoComplete="off" spellCheck={false} />
        <span className="c-hint">Short, with no spaces.</span>
      </div>
      <div className="c-field">
        <label htmlFor="tool-description">What does it do?</label>
        <textarea id="tool-description" className="c-input" rows={3} value={state.toolDescription} onChange={(e) => update({ toolDescription: e.target.value })} />
        <span className="c-hint">Write this for the AI. Later, the AI reads it to decide when to use your tool.</span>
      </div>
    </Step>
  );
}

function InputsStep({ state }: { state: CourseState }) {
  const change = (index: number, patch: Partial<CourseInput>) => update({ inputs: state.inputs.map((input, i) => (i === index ? { ...input, ...patch } : input)) });
  const remove = (index: number) => update({ inputs: state.inputs.filter((_, i) => i !== index) });
  const add = () => update({ inputs: [...state.inputs, { name: "", type: "string", example: "" }] });
  return (
    <Step
      state={state}
      title="What does it need to know?"
      lead={
        <>
          To say hello to someone, your tool needs their name. Each thing a tool needs is called an <strong>input</strong>.
        </>
      }
      next="Next: what it replies"
    >
      <div className="c-stack-s">
        {state.inputs.map((input, index) => (
          <fieldset key={index} className="c-input-row">
            <legend className="sr-only">Input {index + 1}</legend>
            <div className="c-field">
              <label htmlFor={`input-name-${index}`}>Input name</label>
              <input id={`input-name-${index}`} className="c-input" value={input.name} onChange={(e) => change(index, { name: identifier(e.target.value) })} autoComplete="off" spellCheck={false} />
            </div>
            <div className="c-field">
              <label htmlFor={`input-type-${index}`}>It is a</label>
              <select id={`input-type-${index}`} className="c-input" value={input.type} onChange={(e) => change(index, { type: e.target.value as CourseInput["type"] })}>
                <option value="string">Text</option>
                <option value="number">Number</option>
              </select>
            </div>
            <div className="c-field">
              <label htmlFor={`input-example-${index}`}>An example</label>
              <input id={`input-example-${index}`} className="c-input" value={input.example} onChange={(e) => change(index, { example: e.target.value })} autoComplete="off" />
            </div>
            <button type="button" className="c-btn c-btn-quiet c-remove" onClick={() => remove(index)} aria-label={`Remove input ${input.name || index + 1}`}>
              Remove
            </button>
          </fieldset>
        ))}
        {state.inputs.length === 0 && <p className="c-hint">No inputs. That's fine: your tool will always give the same reply.</p>}
        {state.inputs.length < MAX_INPUTS && (
          <button type="button" className="c-btn c-btn-dashed" onClick={add}>
            Add another input
          </button>
        )}
      </div>
    </Step>
  );
}

function ReplyStep({ state }: { state: CourseState }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (name: string) => {
    const el = box.current;
    const at = el ? el.selectionStart : state.reply.length;
    const end = el ? el.selectionEnd : state.reply.length;
    const token = `{{${name}}}`;
    update({ reply: state.reply.slice(0, at) + token + state.reply.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };
  const named = state.inputs.filter((input) => input.name);
  return (
    <Step
      state={state}
      title="What should it say back?"
      lead="When your tool is used, your server sends back a reply. Write yours below."
      next="Next: try it"
    >
      <div className="c-field">
        <label htmlFor="reply">The reply</label>
        <textarea id="reply" ref={box} className="c-input" rows={3} value={state.reply} onChange={(e) => update({ reply: e.target.value })} />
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
        <span className="c-hint">{named.length > 0 ? "With your example, it would reply:" : "It would reply:"}</span>
        <p className="c-bubble">{previewReply(state) || "…"}</p>
      </div>
    </Step>
  );
}

interface RunResult {
  ok: boolean;
  text: string;
  exchange?: Exchange;
}

function RunStep({ state }: { state: CourseState }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(state.inputs.map((input) => [input.name, input.example])));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const run = async () => {
    const empty = state.inputs.find((input) => !(values[input.name] ?? "").trim());
    if (empty) return setResult({ ok: false, text: `Fill in "${empty.name}" first.` });
    const built = buildProject(state);
    if (!built.ok) return setResult({ ok: false, text: built.issues[0]?.message ?? "Something in your server isn't valid yet. Go back and check each step." });
    setBusy(true);
    try {
      const runtime = learner();
      await runtime.load(built.project, state.serverName);
      const exchange = await runtime.send("tools/call", { name: state.toolName, arguments: toArguments(state.inputs, values) }, "tester");
      const reply = resultOf(exchange);
      const text = Array.isArray(reply?.content) ? reply.content.map((part: { text?: string }) => part.text ?? "").join("\n") : "";
      const ok = exchange.kind === "ok";
      setResult({ ok, text: ok ? text : text || errorOf(exchange)?.message || "Your server couldn't answer. Go back and check each step.", exchange });
      if (ok) update({ ran: true });
    } catch (error) {
      setResult({ ok: false, text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      state={state}
      title="Try your server"
      lead={
        <>
          <strong>{state.serverName}</strong> is running in this tab right now. Run your <strong>{state.toolName}</strong> tool and see what comes back.
        </>
      }
      next="Finish chapter 1"
      canFinish={state.ran}
    >
      <form
        className="c-stack-s"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        {state.inputs.map((input) => (
          <div className="c-field" key={input.name}>
            <label htmlFor={`run-${input.name}`}>{input.name}</label>
            <input
              id={`run-${input.name}`}
              className="c-input"
              inputMode={input.type === "number" ? "decimal" : undefined}
              value={values[input.name] ?? ""}
              onChange={(e) => setValues({ ...values, [input.name]: e.target.value })}
              autoComplete="off"
            />
          </div>
        ))}
        <button type="submit" className="c-btn c-btn-run" disabled={busy}>
          {busy ? "Running…" : "Run my tool"}
        </button>
      </form>

      <div aria-live="polite" className="c-stack-s">
        {result && !result.ok && (
          <p className="c-nudge" role="alert">
            {result.text}
          </p>
        )}
        {result?.ok && (
          <>
            <div className="c-answer">
              <Toolbox size={44} />
              <div className="c-stack-xs">
                <span className="c-hint">{state.serverName} replied:</span>
                <p className="c-bubble">{result.text}</p>
              </div>
            </div>
            <p className="c-win">It works. You just built a working MCP server.</p>
            {result.exchange && (
              <details className="c-details">
                <summary>Curious? See the real messages</summary>
                <p className="c-hint">This is exactly what was sent to your server and what it sent back. You don't need to read it yet. Chapter 2 explains it.</p>
                <span className="c-code-label">Sent to your server</span>
                <pre className="c-code">{JSON.stringify(result.exchange.request.body, null, 2)}</pre>
                <span className="c-code-label">What it sent back</span>
                <pre className="c-code">{JSON.stringify(result.exchange.response.body, null, 2)}</pre>
              </details>
            )}
          </>
        )}
      </div>
    </Step>
  );
}

function TakeHome({ state }: { state: CourseState }) {
  const [language, setLanguage] = useState<Language>("python");
  const [failed, setFailed] = useState(false);
  const choice = LANGUAGES.find((item) => item.id === language)!;
  const files = exportFiles(state, language);
  const main = files.find((file) => file.path === choice.mainFile);
  const download = () => {
    setFailed(false);
    downloadZip(state, language).catch(() => setFailed(true));
  };
  return (
    <div className="c-takehome">
      <div className="c-stack-xs">
        <h2 className="c-subtitle">Take your server with you</h2>
        <p className="c-hint">The same server as real code you can run on your computer. Pick a language.</p>
      </div>
      <div className="c-segment" role="group" aria-label="Language">
        {LANGUAGES.map((item) => (
          <button key={item.id} type="button" className={item.id === language ? "c-segment-btn on" : "c-segment-btn"} aria-pressed={item.id === language} onClick={() => setLanguage(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <details className="c-details">
        <summary>Peek at the code</summary>
        <p className="c-hint">Look for your server name, your tool, its inputs and its reply. They are all in here.</p>
        <span className="c-code-label">{choice.mainFile}</span>
        <pre className="c-code">{main?.content}</pre>
      </details>
      <div className="c-nav">
        <button type="button" className="c-btn c-btn-run" onClick={download}>
          Download {choice.label} zip
        </button>
        <span className="c-hint">
          {files.length} files, with steps to run it. Needs {choice.needs}.
        </span>
      </div>
      {failed && (
        <p className="c-nudge" role="alert">
          The download didn't start. Try again, or open "Peek at the code" and copy it.
        </p>
      )}
    </div>
  );
}

function Done({ state }: { state: CourseState }) {
  return (
    <section className="c-card" aria-labelledby="done-title">
      <div className="c-stack-s">
        <Toolbox size={84} />
        <h1 id="done-title" className="c-title">
          Chapter 1 done. You built a server.
        </h1>
        <p className="c-lead">Here is what you made, in the words MCP uses:</p>
      </div>
      <dl className="c-recap">
        <div>
          <dt>Server</dt>
          <dd>
            <strong>{state.serverName}</strong>: a helper that gives AI apps new abilities.
          </dd>
        </div>
        <div>
          <dt>Tool</dt>
          <dd>
            <strong>{state.toolName}</strong>: one job your server can do.
          </dd>
        </div>
        <div>
          <dt>Inputs</dt>
          <dd>{state.inputs.length > 0 ? <><strong>{state.inputs.map((input) => input.name).join(", ")}</strong>: what the tool needs to do its job.</> : "None. Your tool needs nothing to do its job."}</dd>
        </div>
        <div>
          <dt>Result</dt>
          <dd>The reply your tool sends back.</dd>
        </div>
      </dl>
      <TakeHome state={state} />
      <div className="c-next">
        <strong>Next: build a client</strong>
        <span>Just now, this page talked to your server for you. In chapter 2 you build the piece that does the talking. Coming soon.</span>
      </div>
      <div className="c-nav">
        <button type="button" className="c-btn c-btn-quiet c-btn-outline" onClick={() => goTo(1)}>
          Change my server
        </button>
        <button type="button" className="c-btn c-btn-quiet" onClick={startOver}>
          Start over
        </button>
      </div>
    </section>
  );
}
