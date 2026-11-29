/** Real servers: a list of three ready-made servers, and a five-step walkthrough of each. */
import { useState } from "react";
import { useStore } from "../lib/store";
import { gallery } from "../runtime/instances";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { ToolCard } from "./Chapter2";
import { toolsSeen, type ToolSeen } from "./client";
import { GALLERY, galleryServer, type GalleryServer } from "./gallery";
import { AppBubble, Arrow, Cloud, Shell, Toolbox } from "./Shell";
import { course, hostUnlocked, update, type CourseState } from "./state";
import { Progress, RealMessages, Snippet, StepCard } from "./ui";

const STEPS = 5;

/** Sends a real request to the ready-made server, signed with the learner's client name. */
async function ask(server: GalleryServer, state: CourseState, method: string, params: Record<string, unknown> = {}): Promise<Exchange> {
  const runtime = gallery();
  await runtime.load(server.project, server.project.server.name);
  return runtime.send(method, params, "studio", { clientInfo: { name: state.clientName, version: "0.1.0" } });
}

const textOf = (exchange: Exchange) => resultOf(exchange)?.content?.map((part: { text?: string }) => part.text ?? "").join("\n") || errorOf(exchange)?.message || "";

export function Gallery() {
  const state = useStore(course, (s) => s);
  const id = /^#\/servers\/([a-z]+)/.exec(window.location.hash)?.[1];
  const server = id ? galleryServer(id) : undefined;

  if (!hostUnlocked(state)) {
    return (
      <Shell chapter={null} part="server">
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your client first</h1>
            <p className="c-lead">Here you talk to ready-made servers the way a client does. Finish chapters 1 and 2, then come back.</p>
          </div>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href={state.step > 5 ? "#/client" : "#/learn"}>
              Carry on with the course
            </a>
          </div>
        </section>
      </Shell>
    );
  }
  if (server) {
    return (
      <Shell chapter={null} part="server">
        <Walkthrough key={server.id} server={server} state={state} />
      </Shell>
    );
  }
  return (
    <Shell chapter={null} part="server">
      <section className="c-card" aria-labelledby="gallery-title">
        <div className="c-stack-s">
          <h1 id="gallery-title" className="c-title">
            Real servers
          </h1>
          <p className="c-lead">Your server says hello. Here are three kinds of server people use every day. Each one is a small practice version that runs in this tab, so you can look at its tools and try them.</p>
        </div>
        <ul className="c-gallery">
          {GALLERY.map((item) => (
            <li key={item.id}>
              <a className="c-extra" href={`#/servers/${item.id}`}>
                <strong>{item.title}</strong>
                <span>{item.about}</span>
                <span className="c-hint">
                  {item.project.tools?.length} tools · about 3 minutes{state.seenServers.includes(item.id) ? " · Done" : ""}
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="c-hint">These are teaching versions, made small on purpose. The last step of each one points you to the real server for that job.</p>
        <div className="c-nav">
          <a className="c-btn c-btn-quiet c-btn-outline" href="#/">
            Back to the start
          </a>
        </div>
      </section>
    </Shell>
  );
}

function Walkthrough({ server, state }: { server: GalleryServer; state: CourseState }) {
  const [step, setStep] = useState(1);
  const [tools, setTools] = useState<ToolSeen[] | null>(null);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState(false);
  const go = (to: number) => {
    setStep(to);
    globalThis.scrollTo?.({ top: 0 });
  };
  const frame = { onBack: step > 1 ? () => go(step - 1) : undefined, onNext: () => go(step + 1) };
  const name = server.project.server.name;

  return (
    <>
      <Progress step={step} total={STEPS} label={server.title} />
      {step === 1 && (
        <StepCard title={server.title} lead={server.lead} next="Next: see its tools" {...frame} blocker={() => null}>
          <div className="c-picture c-picture-3">
            <div className="c-picture-side">
              <AppBubble />
              <strong>An AI app</strong>
              <span>"{server.asks[0]}"</span>
            </div>
            <Arrow />
            <div className="c-picture-side">
              <Toolbox />
              <strong>{name}</strong>
              <span>{server.project.tools?.length} tools</span>
            </div>
            {server.id === "github" && (
              <>
                <Arrow />
                <div className="c-picture-side">
                  <Cloud />
                  <strong>GitHub</strong>
                  <span>Has the answers</span>
                </div>
              </>
            )}
          </div>
          <div className="c-preview">
            <span className="c-hint">With this server, a person could ask their AI app:</span>
            <ul className="c-list">
              {server.asks.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p className="c-hint">This practice version works on: {server.sample}</p>
        </StepCard>
      )}
      {step === 2 && <ToolsStep server={server} state={state} tools={tools} onTools={setTools} frame={frame} />}
      {step === 3 && <TryStep server={server} state={state} tools={tools} tried={tried} onTried={() => setTried(true)} frame={frame} />}
      {step === 4 && <LessonStep server={server} state={state} refused={refused} onRefused={() => setRefused(true)} frame={frame} />}
      {step === 5 && (
        <StepCard title="Using the real thing" lead={server.real.lead} onBack={frame.onBack} onNext={() => undefined} blocker={() => null}>
          {server.real.snippet && <Snippet label={server.real.snippet.label} text={server.real.snippet.text} />}
          {server.real.after && <p className="c-hint">{server.real.after}</p>}
          <div className="c-preview">
            <span className="c-code-label c-code-label-inline">Before you do</span>
            <ul className="c-list">
              {server.real.cautions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p className="c-hint">
            Setup steps change over time. The current ones are here: <a href={server.real.link.href}>{server.real.link.label}</a>.
          </p>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href="#/servers" onClick={() => !state.seenServers.includes(server.id) && update({ seenServers: [...state.seenServers, server.id] })}>
              Done. See the other servers
            </a>
          </div>
        </StepCard>
      )}
    </>
  );
}

type Frame = { onBack?: () => void; onNext: () => void };

function ToolsStep({ server, state, tools, onTools, frame }: { server: GalleryServer; state: CourseState; tools: ToolSeen[] | null; onTools: (tools: ToolSeen[]) => void; frame: Frame }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const name = server.project.server.name;
  const list = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const answer = await ask(server, state, "tools/list");
      if (answer.kind !== "ok") throw new Error(textOf(answer) || "The server couldn't answer.");
      setExchange(answer);
      onTools(toolsSeen(resultOf(answer)));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <StepCard
      title="Ask what it can do"
      lead={
        <>
          You have never seen <strong>{name}</strong> before. Neither has your client. Find out what it offers the same way as in chapter 2: ask.
        </>
      }
      next="Next: try a tool"
      {...frame}
      blocker={() => (tools ? null : "Ask for its tools first.")}
    >
      <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void list()}>
        {busy ? "Asking…" : "Ask for its tools"}
      </button>
      <div aria-live="polite" className="c-stack-s">
        {problem && (
          <p className="c-nudge" role="alert">
            {problem}
          </p>
        )}
        {tools && (
          <>
            <div className="c-answer">
              <Toolbox size={44} />
              <div className="c-stack-xs">
                <span className="c-hint">{name} answered:</span>
                <div className="c-bubble">
                  <div className="c-stack-xs">
                    <span>I have {tools.length} tools:</span>
                    {tools.map((tool) => (
                      <ToolCard key={tool.name} tool={tool} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <p className="c-note">
              <strong>Worth noticing:</strong> each description says what the tool does and when to use it. That is how a model picks one tool out of several, the way you did in chapter 3.
            </p>
            {exchange && <RealMessages exchange={exchange} note="The same tools/list message your client sent to your own server. Every MCP server answers it." />}
          </>
        )}
      </div>
    </StepCard>
  );
}

function TryStep({ server, state, tools, tried, onTried, frame }: { server: GalleryServer; state: CourseState; tools: ToolSeen[] | null; tried: boolean; onTried: () => void; frame: Frame }) {
  const [picked, setPicked] = useState(tools?.[0]?.name ?? "");
  const [values, setValues] = useState<Record<string, Record<string, string>>>(server.examples);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; exchange?: Exchange } | null>(null);
  const tool = tools?.find((item) => item.name === picked) ?? tools?.[0];
  const mine = (tool && values[tool.name]) || {};

  const run = async () => {
    if (!tool) return;
    const args: Record<string, unknown> = {};
    for (const input of tool.inputs) {
      const raw = (mine[input.name] ?? "").trim();
      if (raw === "" && input.required) return setResult({ ok: false, text: `Fill in "${input.name}" first.` });
      if (raw !== "") args[input.name] = raw;
    }
    setBusy(true);
    try {
      const exchange = await ask(server, state, "tools/call", { name: tool.name, arguments: args });
      const ok = exchange.kind === "ok";
      const text = textOf(exchange);
      setResult({ ok, text: ok ? text : server.id === "github" ? `GitHub couldn't be reached, or has had enough questions from your connection for now. Try again in a while, or carry on. (${text})` : text, exchange });
      onTried();
    } catch (error) {
      setResult({ ok: false, text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepCard title="Try its tools" lead="Pick a tool and run it. This sends a real tools/call, the same message as in chapter 2. Try more than one." next="Next: the lesson in this server" {...frame} blocker={() => (tried ? null : "Run a tool first.")}>
      {tools && tool ? (
        <>
          <div className="c-segment c-segment-wrap" role="group" aria-label="Tool">
            {tools.map((item) => (
              <button
                key={item.name}
                type="button"
                className={item.name === tool.name ? "c-segment-btn on" : "c-segment-btn"}
                aria-pressed={item.name === tool.name}
                onClick={() => {
                  setPicked(item.name);
                  setResult(null);
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          <p className="c-hint">{tool.description}</p>
          <form
            className="c-stack-s"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            {tool.inputs.map((input) => (
              <div className="c-field" key={input.name}>
                <label htmlFor={`try-${tool.name}-${input.name}`}>{input.name}</label>
                <input id={`try-${tool.name}-${input.name}`} className="c-input" value={mine[input.name] ?? ""} onChange={(e) => setValues({ ...values, [tool.name]: { ...mine, [input.name]: e.target.value } })} autoComplete="off" spellCheck={false} />
                {input.hint && <span className="c-hint">{input.hint}</span>}
              </div>
            ))}
            {tool.inputs.length === 0 && <p className="c-hint">This tool needs no inputs.</p>}
            <button type="submit" className="c-btn c-btn-run" disabled={busy}>
              {busy ? "Running…" : `Run ${tool.name}`}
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
                <span className="c-code-label c-code-label-inline">The result, as the model reads it</span>
                <pre className="c-code c-code-result">{result.text}</pre>
                {result.exchange && <RealMessages exchange={result.exchange} note="The request your client sent and the result that came back." />}
              </>
            )}
          </div>
        </>
      ) : (
        <p className="c-hint">Go back one step and ask for its tools first.</p>
      )}
    </StepCard>
  );
}

function LessonStep({ server, state, refused, onRefused, frame }: { server: GalleryServer; state: CourseState; refused: boolean; onRefused: () => void; frame: Frame }) {
  const { lesson } = server;
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; exchange?: Exchange } | null>(null);
  const attempt = async () => {
    if (!lesson.attempt) return;
    setBusy(true);
    try {
      const exchange = await ask(server, state, "tools/call", lesson.attempt.call);
      setAnswer({ text: textOf(exchange), exchange });
      if (exchange.kind !== "ok") onRefused();
    } catch (error) {
      setAnswer({ text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const shown = !lesson.attempt || refused;
  return (
    <StepCard title={lesson.title} lead={lesson.lead} next="Next: using the real thing" {...frame} blocker={() => (shown ? null : "Send the request first.")}>
      {lesson.attempt && (
        <>
          <div className="c-ask">
            <AppBubble size={44} />
            <div className="c-stack-xs">
              <span className="c-hint">A model that was tricked might ask:</span>
              <p className="c-bubble c-bubble-out">{lesson.attempt.words}</p>
            </div>
          </div>
          <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void attempt()}>
            {busy ? "Sending…" : lesson.attempt.label}
          </button>
        </>
      )}
      <div aria-live="polite" className="c-stack-s">
        {answer && (
          <div className="c-answer">
            <Toolbox size={44} />
            <div className="c-stack-xs">
              <span className="c-hint">{server.project.server.name} answered:</span>
              <div className="c-bubble c-bubble-error">{answer.text}</div>
            </div>
          </div>
        )}
        {shown && (
          <>
            <ul className="c-list">
              {lesson.points.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="c-note">
              <strong>Worth remembering:</strong> {lesson.remember}
            </p>
            {answer?.exchange && <RealMessages exchange={answer.exchange} note={'The result carries "isError": true. The tool ran and reported a problem the model can read.'} />}
          </>
        )}
      </div>
    </StepCard>
  );
}
