import { useEffect, useState, type ReactNode } from "react";
import { META } from "@mcp-studio/core";
import { useStore } from "../lib/store";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { CLIENT_VERSION, introduction, sampleRequest, sendAsClient, toolsSeen, type ToolSeen } from "./client";
import { AppBubble, Arrow, Messenger, Shell, Toolbox } from "./Shell";
import { CHAPTER_2_STEPS, CLIENT_DONE_STEP, clientProblem, clientUnlocked, course, goToClient, markSent, serverSlug, update, type CourseState } from "./state";
import { TakeHome } from "./TakeHome";
import { Progress, RealMessages, StepCard } from "./ui";

export function Chapter2() {
  const state = useStore(course, (s) => s);
  if (!clientUnlocked(state)) {
    return (
      <Shell chapter={2}>
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your server first</h1>
            <p className="c-lead">A client needs a server to talk to. Finish chapter 1, then come back here.</p>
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
  if (state.clientStep >= CLIENT_DONE_STEP) {
    return (
      <Shell chapter={2}>
        <Done state={state} />
      </Shell>
    );
  }
  return (
    <Shell chapter={2}>
      <Progress step={state.clientStep} total={CHAPTER_2_STEPS} label={state.clientStep > 1 ? state.clientName : undefined} icon={<Messenger size={26} />} />
      {state.clientStep === 1 && <NameStep state={state} />}
      {state.clientStep === 2 && <HelloStep state={state} />}
      {state.clientStep === 3 && <ListStep state={state} />}
      {state.clientStep === 4 && <InsideStep state={state} />}
      {state.clientStep === 5 && <CallStep state={state} />}
      {state.clientStep === 6 && <ErrorStep state={state} />}
    </Shell>
  );
}

function Step({ state, title, lead, next, children }: { state: CourseState; title: string; lead: ReactNode; next: string; children: ReactNode }) {
  return (
    <StepCard
      title={title}
      lead={lead}
      next={next}
      onBack={state.clientStep > 1 ? () => goToClient(state.clientStep - 1) : undefined}
      onNext={() => goToClient(state.clientStep + 1)}
      blocker={() => clientProblem(state, state.clientStep)}
    >
      {children}
    </StepCard>
  );
}

function NameStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Now build the messenger"
      lead={
        <>
          In chapter 1, this page talked to your server for you. The piece that does the talking is called a <strong>client</strong>. It sits inside an AI app and carries messages to a server and back.
        </>
      }
      next="Next: say hello"
    >
      <div className="c-picture c-picture-3">
        <div className="c-picture-side">
          <AppBubble />
          <strong>An AI app</strong>
          <span>Wants something done</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Messenger />
          <strong>Your client</strong>
          <span>Carries the message</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Toolbox />
          <strong>{state.serverName}</strong>
          <span>Does the job</span>
        </div>
      </div>
      <div className="c-field">
        <label htmlFor="client-name">What should we call your client?</label>
        <input id="client-name" className="c-input" value={state.clientName} onChange={(e) => update({ clientName: serverSlug(e.target.value) })} autoComplete="off" spellCheck={false} />
        <span className="c-hint">Your client signs every message with this name.</span>
      </div>
    </Step>
  );
}

/** The message about to be sent, in plain words, with the name MCP gives it. */
function Ask({ words, method, children }: { words: string; method: string; children?: ReactNode }) {
  return (
    <div className="c-ask">
      <Messenger size={44} />
      <div className="c-stack-xs">
        <span className="c-hint">Your client will ask:</span>
        <p className="c-bubble c-bubble-out">{words}</p>
        <span className="c-hint">
          In MCP, this message is called <code className="c-tag">{method}</code>
        </span>
        {children}
      </div>
    </div>
  );
}

interface Sent {
  exchange?: Exchange;
  problem?: string;
}

/** Sends one message from the learner's client and keeps the answer. */
function useSend(state: CourseState, method: string) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const send = async (params: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const exchange = await sendAsClient(state, method, params);
      if (exchange.kind === "ok") {
        markSent(method);
        setSent({ exchange });
      } else {
        const text = resultOf(exchange)?.content?.[0]?.text;
        setSent({ exchange, problem: text || errorOf(exchange)?.message || "Your server couldn't answer." });
      }
    } catch (error) {
      setSent({ problem: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return { busy, sent, send };
}

function HelloStep({ state }: { state: CourseState }) {
  const { busy, sent, send } = useSend(state, "server/discover");
  const ok = sent?.exchange && !sent.problem ? sent.exchange : null;
  return (
    <Step
      state={state}
      title="Say hello first"
      lead={
        <>
          A client always speaks first. A server only answers. Start by asking <strong>{state.serverName}</strong> who it is.
        </>
      }
      next="Next: ask for its tools"
    >
      <Ask words="Who are you, and what can you do?" method="server/discover" />
      <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void send()}>
        {busy ? "Sending…" : "Send it"}
      </button>
      <div aria-live="polite" className="c-stack-s">
        {sent?.problem && (
          <p className="c-nudge" role="alert">
            {sent.problem}
          </p>
        )}
        {ok && (
          <>
            <Answer from={state.serverName}>{introduction(ok)}</Answer>
            <p className="c-win">Your client and your server just had their first conversation.</p>
            <RealMessages exchange={ok} note="The question your client sent and the answer it got. Step 4 shows you how to read them." />
          </>
        )}
      </div>
    </Step>
  );
}

export function Answer({ from, children }: { from: string; children: ReactNode }) {
  return (
    <div className="c-answer">
      <Toolbox size={44} />
      <div className="c-stack-xs">
        <span className="c-hint">{from} answered:</span>
        <div className="c-bubble">{children}</div>
      </div>
    </div>
  );
}

export function ToolCard({ tool }: { tool: ToolSeen }) {
  return (
    <div className="c-toolcard">
      <strong className="c-toolcard-name">{tool.name}</strong>
      <span>{tool.description}</span>
      <span className="c-hint">
        {tool.inputs.length > 0 ? `Needs: ${tool.inputs.map((input) => `${input.name} (${input.type})`).join(", ")}` : "Needs nothing."}
      </span>
    </div>
  );
}

function ListStep({ state }: { state: CourseState }) {
  const { busy, sent, send } = useSend(state, "tools/list");
  const ok = sent?.exchange && !sent.problem ? sent.exchange : null;
  const tools = ok ? toolsSeen(resultOf(ok)) : [];
  return (
    <Step state={state} title="Ask what it can do" lead="Your client doesn't know your server's tools yet. The only way to find out is to ask." next="Next: look inside a message">
      <Ask words="What tools do you have?" method="tools/list" />
      <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void send()}>
        {busy ? "Sending…" : "Send it"}
      </button>
      <div aria-live="polite" className="c-stack-s">
        {sent?.problem && (
          <p className="c-nudge" role="alert">
            {sent.problem}
          </p>
        )}
        {ok && (
          <>
            <Answer from={state.serverName}>
              <div className="c-stack-xs">
                <span>{tools.length === 1 ? "I have one tool:" : `I have ${tools.length} tools:`}</span>
                {tools.map((tool) => (
                  <ToolCard key={tool.name} tool={tool} />
                ))}
              </div>
            </Answer>
            <p className="c-note">
              <strong>Worth remembering:</strong> this list is all a client ever knows about a server. It sees each tool's name, description and inputs, and never how the tool works inside.
            </p>
            <RealMessages exchange={ok} note="The question your client sent and the answer it got. The next step shows you how to read them." />
          </>
        )}
      </div>
    </Step>
  );
}

type PartId = "format" | "id" | "method" | "version" | "who" | "extras";

function InsideStep({ state }: { state: CourseState }) {
  const [picked, setPicked] = useState<PartId>("method");
  const request = sampleRequest(state, "tools/list");
  const meta = (request.params?._meta ?? {}) as Record<string, unknown>;
  const explain: Record<PartId, { label: string; text: string }> = {
    method: { label: "method", text: 'What your client is asking for. "tools/list" means "list your tools".' },
    id: { label: "id", text: "A number your client picks. The reply carries the same number, so your client knows which question it answers." },
    format: { label: "jsonrpc", text: 'The message format MCP is built on, called JSON-RPC. It is always "2.0", so you can ignore it.' },
    version: { label: "protocol version", text: "Which version of MCP your client speaks. It goes in every message, so the server never has to remember who it is talking to." },
    who: { label: "client info", text: `Who is asking. "${state.clientName}" is the name you gave your client.` },
    extras: { label: "client capabilities", text: "Extra things your client can do. Yours has none yet, so it is empty." },
  };
  const line = (id: PartId, indent: number, text: string) => (
    <button type="button" className={picked === id ? "c-part on" : "c-part"} aria-pressed={picked === id} onClick={() => setPicked(id)} style={{ paddingLeft: 12 + indent * 16 }}>
      {text}
    </button>
  );
  const plain = (indent: number, text: string) => (
    <span className="c-part-plain" style={{ paddingLeft: 12 + indent * 16 }}>
      {text}
    </span>
  );
  return (
    <Step state={state} title="Look inside a message" lead="You've sent two messages. Every MCP message has the same few parts. This is the one that asked for the tools. Tap a line to see what it's for." next="Next: use the tool">
      <div className="c-message" role="group" aria-label="The tools/list message">
        {plain(0, "{")}
        {line("format", 1, `"jsonrpc": ${JSON.stringify(request.jsonrpc)},`)}
        {line("id", 1, `"id": ${JSON.stringify(request.id)},`)}
        {line("method", 1, `"method": ${JSON.stringify(request.method)},`)}
        {plain(1, `"params": {`)}
        {plain(2, `"_meta": {`)}
        {line("version", 3, `"${META.protocolVersion}": ${JSON.stringify(meta[META.protocolVersion])},`)}
        {line("who", 3, `"${META.clientInfo}": ${JSON.stringify(meta[META.clientInfo], null, 2)},`)}
        {line("extras", 3, `"${META.clientCapabilities}": ${JSON.stringify(meta[META.clientCapabilities])}`)}
        {plain(2, "}")}
        {plain(1, "}")}
        {plain(0, "}")}
      </div>
      <div className="c-preview" aria-live="polite">
        <span className="c-code-label c-code-label-inline">{explain[picked].label}</span>
        <p className="c-explain">{explain[picked].text}</p>
      </div>
      <p className="c-note">
        <strong>The reply</strong> comes back with the same id and a <strong>result</strong>: the answer. A message that asks is called a <strong>request</strong>. The answer is called a <strong>response</strong>.
      </p>
    </Step>
  );
}

function CallStep({ state }: { state: CourseState }) {
  const [tool, setTool] = useState<ToolSeen | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<string | null>(null);
  const { busy, sent, send } = useSend(state, "tools/call");

  // The form is built from what tools/list returns, the same way a real client learns a tool's inputs.
  useEffect(() => {
    let live = true;
    sendAsClient(state, "tools/list")
      .then((exchange) => live && setTool(toolsSeen(resultOf(exchange))[0] ?? null))
      .catch(() => live && setTool(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const args: Record<string, unknown> = {};
  for (const input of tool?.inputs ?? []) {
    const raw = (values[input.name] ?? "").trim();
    if (raw !== "") args[input.name] = input.type === "number" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
  }
  const params = { name: tool?.name ?? state.toolName, arguments: args };
  const ok = sent?.exchange && !sent.problem ? sent.exchange : null;
  const reply = ok ? resultOf(ok)?.content?.map((part: { text?: string }) => part.text ?? "").join("\n") : "";

  const submit = () => {
    const empty = tool?.inputs.find((input) => input.required && args[input.name] === undefined);
    setMissing(empty ? `Fill in "${empty.name}" first.` : null);
    if (!empty) void send(params);
  };

  return (
    <Step
      state={state}
      title="Use the tool"
      lead={
        <>
          Now the real thing: ask your server to run <strong>{params.name}</strong>. Your client knows which inputs to fill in because the tools list told it.
        </>
      }
      next="Next: when it goes wrong"
    >
      <form
        className="c-stack-s"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {(tool?.inputs ?? []).map((input) => (
          <div className="c-field" key={input.name}>
            <label htmlFor={`call-${input.name}`}>{input.name}</label>
            <input
              id={`call-${input.name}`}
              className="c-input"
              inputMode={input.type === "number" ? "decimal" : undefined}
              placeholder={input.hint}
              value={values[input.name] ?? ""}
              onChange={(e) => setValues({ ...values, [input.name]: e.target.value })}
              autoComplete="off"
            />
          </div>
        ))}
        <Ask words={`Please run ${params.name}.`} method="tools/call">
          <pre className="c-code c-code-small" aria-label="What your client will send">
            {JSON.stringify(params, null, 2)}
          </pre>
        </Ask>
        <button type="submit" className="c-btn c-btn-run" disabled={busy || !tool}>
          {busy ? "Sending…" : "Send it"}
        </button>
      </form>
      <div aria-live="polite" className="c-stack-s">
        {(missing || sent?.problem) && (
          <p className="c-nudge" role="alert">
            {missing || sent?.problem}
          </p>
        )}
        {ok && !missing && (
          <>
            <Answer from={state.serverName}>{reply}</Answer>
            <p className="c-win">Your own client just used your own server.</p>
            <RealMessages exchange={ok} note="You can read these now: the method, the id, who is asking, and the result that came back." />
          </>
        )}
      </div>
    </Step>
  );
}

const WRONG_TOOL = "fly_to_the_moon";

function ErrorStep({ state }: { state: CourseState }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const send = async () => {
    setBusy(true);
    try {
      const exchange = await sendAsClient(state, "tools/call", { name: WRONG_TOOL, arguments: {} });
      const problem = errorOf(exchange)?.message ?? resultOf(exchange)?.content?.[0]?.text ?? "";
      setSent({ exchange, problem });
      if (exchange.kind !== "ok") markSent("error");
    } catch (error) {
      setSent({ problem: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Step
      state={state}
      title="When something goes wrong"
      lead={
        <>
          Not every request works. Ask <strong>{state.serverName}</strong> for a tool it doesn't have, and see what a server does.
        </>
      }
      next="Finish chapter 2"
    >
      <Ask words={`Please run ${WRONG_TOOL}.`} method="tools/call" />
      <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void send()}>
        {busy ? "Sending…" : "Send it"}
      </button>
      <div aria-live="polite" className="c-stack-s">
        {sent && !sent.exchange && (
          <p className="c-nudge" role="alert">
            {sent.problem}
          </p>
        )}
        {sent?.exchange && (
          <>
            <div className="c-answer">
              <Toolbox size={44} />
              <div className="c-stack-xs">
                <span className="c-hint">{state.serverName} answered with an error:</span>
                <div className="c-bubble c-bubble-error">{sent.problem}</div>
              </div>
            </div>
            <p className="c-note">
              <strong>Worth remembering:</strong> the server didn't crash or go silent. It sent back an <strong>error</strong>: a response that says what went wrong, with the same id as the request. Your client can read it and try something else.
            </p>
            <RealMessages exchange={sent.exchange} note={'Look for "error" where "result" used to be. It carries a code and a message.'} />
          </>
        )}
      </div>
    </Step>
  );
}

function Done({ state }: { state: CourseState }) {
  return (
    <section className="c-card" aria-labelledby="done-title">
      <div className="c-stack-s">
        <Messenger size={84} />
        <h1 id="done-title" className="c-title">
          Chapter 2 done. You built a client.
        </h1>
        <p className="c-lead">Here is what you learned, in the words MCP uses:</p>
      </div>
      <dl className="c-recap">
        <div>
          <dt>Client</dt>
          <dd>
            <strong>{state.clientName}</strong> (version {CLIENT_VERSION}): carries messages between an AI app and a server.
          </dd>
        </div>
        <div>
          <dt>Request</dt>
          <dd>A message the client sends. The client always speaks first.</dd>
        </div>
        <div>
          <dt>Response</dt>
          <dd>The server's answer, matched to the request by its id.</dd>
        </div>
        <div>
          <dt>Error</dt>
          <dd>A response that says what went wrong, sent in place of a result.</dd>
        </div>
        <div>
          <dt>Messages</dt>
          <dd>
            <code className="c-tag">server/discover</code> who are you? <code className="c-tag">tools/list</code> what can you do? <code className="c-tag">tools/call</code> please do it.
          </dd>
        </div>
      </dl>
      <TakeHome state={state} kind="client" />
      <div className="c-next">
        <strong>Next: build a host</strong>
        <span>Your client can carry messages, but something has to decide what to ask and when. That is the host: the AI app, with a model inside.</span>
      </div>
      <div className="c-nav">
        <a className="c-btn c-btn-primary" href="#/host">
          Start chapter 3
        </a>
        <button type="button" className="c-btn c-btn-quiet c-btn-outline" onClick={() => goToClient(1)}>
          Go through it again
        </button>
      </div>
    </section>
  );
}
