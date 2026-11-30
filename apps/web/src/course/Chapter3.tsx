import { useEffect, useRef, useState, type ReactNode } from "react";
import { VideoCards } from "../kagitha/VideoCards";
import { useStore } from "../lib/store";
import { errorOf, resultOf } from "../runtime/runtime";
import { Answer, ToolCard } from "./Chapter2";
import { sendAsClient, toolsSeen, type ToolSeen } from "./client";
import { AppBubble, Arrow, Messenger, Model, Person, Shell, Toolbox } from "./Shell";
import { CHAPTER_3_STEPS, course, goToHost, HOST_DONE_STEP, hostProblem, hostUnlocked, startOver, update, type CourseState } from "./state";
import { listed, namesIn } from "./github";
import { ExtrasList } from "./Extras";
import { Progress, StartOver, StepCard } from "./ui";

export function Chapter3() {
  const state = useStore(course, (s) => s);
  if (!hostUnlocked(state)) {
    return (
      <Shell chapter={3}>
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your client first</h1>
            <p className="c-lead">A host needs a client to carry its messages. Finish chapter 2, then come back here.</p>
          </div>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href="#/client">
              Go to chapter 2
            </a>
          </div>
        </section>
      </Shell>
    );
  }
  if (state.hostStep >= HOST_DONE_STEP) {
    return (
      <Shell chapter={3}>
        <Done state={state} />
      </Shell>
    );
  }
  return (
    <Shell chapter={3}>
      <Progress step={state.hostStep} total={CHAPTER_3_STEPS} label={state.hostStep > 1 ? state.hostName : undefined} icon={<AppBubble size={26} />} />
      {state.hostStep === 1 && <NameStep state={state} />}
      {state.hostStep === 2 && <ConnectStep state={state} />}
      {state.hostStep === 3 && <AskStep state={state} />}
      {state.hostStep === 4 && <ChooseStep state={state} />}
      {state.hostStep === 5 && <FillStep state={state} />}
      {state.hostStep === 6 && <ReplyStep state={state} />}
      {state.hostStep === 7 && <TripStep state={state} />}
    </Shell>
  );
}

function Step({ state, title, lead, next, children }: { state: CourseState; title: string; lead: ReactNode; next: string; children: ReactNode }) {
  return (
    <StepCard
      title={title}
      lead={lead}
      next={next}
      onBack={state.hostStep > 1 ? () => goToHost(state.hostStep - 1) : undefined}
      onNext={() => goToHost(state.hostStep + 1)}
      blocker={() => hostProblem(state, state.hostStep)}
    >
      {children}
    </StepCard>
  );
}

/** The learner's tools as a client sees them: fetched with a real tools/list. */
function useTools(state: CourseState): ToolSeen[] | null {
  const [tools, setTools] = useState<ToolSeen[] | null>(null);
  useEffect(() => {
    let live = true;
    sendAsClient(state, "tools/list")
      .then((exchange) => live && setTools(toolsSeen(resultOf(exchange))))
      .catch(() => live && setTools(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return tools;
}

/** The first tool, the one the learner wrote their request for. */
function useTool(state: CourseState): ToolSeen | null {
  const tools = useTools(state);
  return tools?.find((tool) => tool.name === state.toolName) ?? tools?.[0] ?? null;
}

function Said({ who, icon, children, out }: { who: string; icon: ReactNode; children: ReactNode; out?: boolean }) {
  return (
    <div className="c-answer">
      {icon}
      <div className="c-stack-xs">
        <span className="c-hint">{who}</span>
        <div className={out ? "c-bubble c-bubble-person" : "c-bubble"}>{children}</div>
      </div>
    </div>
  );
}

function NameStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Last piece: the host"
      lead={
        <>
          The <strong>host</strong> is the AI app itself: the chat a person types into. Inside it are a <strong>model</strong>, the AI that does the thinking, and the client you just built.
        </>
      }
      next="Next: connect your server"
    >
      <div className="c-picture c-picture-3">
        <div className="c-picture-side">
          <Person />
          <strong>A person</strong>
          <span>Types a request</span>
        </div>
        <Arrow />
        <div className="c-hostbox">
          <span className="c-hostbox-label">Your AI app (the host)</span>
          <div className="c-hostbox-inside">
            <div className="c-picture-side">
              <Model size={56} />
              <strong>Model</strong>
              <span>Decides</span>
            </div>
            <div className="c-picture-side">
              <Messenger size={56} />
              <strong>{state.clientName}</strong>
              <span>Carries</span>
            </div>
          </div>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Toolbox />
          <strong>{state.serverName}</strong>
          <span>Does the job</span>
        </div>
      </div>
      <div className="c-field">
        <label htmlFor="host-name">What should we call your AI app?</label>
        <input id="host-name" className="c-input" value={state.hostName} onChange={(e) => update({ hostName: e.target.value.slice(0, 40) })} autoComplete="off" />
        <span className="c-hint">Real hosts include chat apps and coding assistants. Yours is a small practice one.</span>
      </div>
    </Step>
  );
}

function ConnectStep({ state }: { state: CourseState }) {
  const [busy, setBusy] = useState(false);
  const [tools, setTools] = useState<ToolSeen[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const connect = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const exchange = await sendAsClient(state, "tools/list");
      if (exchange.kind !== "ok") throw new Error(errorOf(exchange)?.message ?? "Your server couldn't answer.");
      setTools(toolsSeen(resultOf(exchange)));
      update({ hostConnected: true });
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Step
      state={state}
      title="Connect your server"
      lead={
        <>
          Before anyone types a word, a host connects to its servers. Its client asks each one for its tools, then hands the list to the model.
        </>
      }
      next="Next: a person asks"
    >
      <button type="button" className="c-btn c-btn-run" disabled={busy} onClick={() => void connect()}>
        {busy ? "Connecting…" : `Connect ${state.serverName}`}
      </button>
      <div aria-live="polite" className="c-stack-s">
        {problem && (
          <p className="c-nudge" role="alert">
            {problem}
          </p>
        )}
        {tools && (
          <>
            <p className="c-win">Connected.</p>
            <Said who={`${state.clientName} asked for the tools and told the model:`} icon={<Messenger size={44} />}>
              <div className="c-stack-xs">
                <span>{tools.length === 1 ? "You can use one tool:" : `You can use ${tools.length} tools:`}</span>
                {tools.map((tool) => (
                  <ToolCard key={tool.name} tool={tool} />
                ))}
              </div>
            </Said>
            <p className="c-note">
              <strong>Worth remembering:</strong> that was the same <code className="c-tag">tools/list</code> message you sent in chapter 2. The model now knows the tool exists, and nothing else about your server.
            </p>
          </>
        )}
      </div>
    </Step>
  );
}

function AskStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="A person asks for something"
      lead={
        <>
          People don't know about tools. They just type what they want. Write something a person might type that your <strong>{state.toolName}</strong> tool could help with.
        </>
      }
      next="Next: be the model"
    >
      <div className="c-preview">
        <span className="c-hint">As a reminder, your tool:</span>
        <ToolCard tool={{ name: state.toolName, description: state.toolDescription, inputs: state.inputs.map((input) => ({ name: input.name, type: input.type === "number" ? "number" : "text", hint: "", required: true })) }} />
      </div>
      <div className="c-field">
        <label htmlFor="ask">What the person types</label>
        <textarea id="ask" className="c-input" rows={2} value={state.ask} onChange={(e) => update({ ask: e.target.value })} />
        <span className="c-hint">Write it the way you'd say it to a friend. Include anything the tool needs, like a name.</span>
      </div>
    </Step>
  );
}

/** What the model can do with a request: use one of the tools, by name, or answer without one. */
const ALONE = "";

function ChooseStep({ state }: { state: CourseState }) {
  const tools = useTools(state);
  const name = state.toolName;
  const several = (tools?.length ?? 1) > 1;
  const rounds: { ask: string; right: string; good: string; bad: string }[] = [
    {
      ask: state.ask,
      right: name,
      good: `Right. The request matches what the description of ${name} says it does, so the model reaches for it.`,
      bad: `Look again at the description of ${name}. You wrote this request for it, so a model that reads the descriptions would use that tool.`,
    },
    // One round for each tool added after chapter 1, so the choice between tools is a real one.
    ...state.extraTools
      .filter((tool) => tool.ask.trim())
      .map((tool) => ({
        ask: tool.ask,
        right: tool.name,
        good: `Right. This time ${tool.name} is the one whose description fits. The model picked between your tools by reading what each one says it does.`,
        bad: `Read the descriptions again. One of them says it is for exactly this, and it is ${tool.name}.`,
      })),
    {
      ask: "What is 2 + 2?",
      right: ALONE,
      good: "Right. No tool fits, so the model just answers. Tools are there when needed, not for everything.",
      bad: several ? "None of your tools can do sums. Their descriptions say what they are for, and this isn't it. A model would answer on its own." : `${name} can't do sums. Its description says what it's for, and this isn't it. A model would answer on its own.`,
    },
  ];
  const [round, setRound] = useState(0);
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const current = rounds[Math.min(round, rounds.length - 1)]!;
  const finished = round >= rounds.length;

  const choose = (choice: string) => {
    const ok = choice === current.right;
    setVerdict({ ok, text: ok ? current.good : current.bad });
    if (ok && round === rounds.length - 1) update({ hostChose: true });
  };
  const onward = () => {
    setVerdict(null);
    setRound(round + 1);
  };

  return (
    <Step
      state={state}
      title="Be the model"
      lead="A model never sees a server's code. It sees what the person typed and the list of tools, and it has to choose. For a moment, you are the model."
      next="Next: fill in the inputs"
    >
      {!finished && (
        <>
          <span className="c-round">
            Choice {round + 1} of {rounds.length}
          </span>
          <Said who="The person typed:" icon={<Person size={44} />} out>
            {current.ask}
          </Said>
          <div className="c-preview">
            <span className="c-hint">{several ? "The tools you can see:" : "The tool you can see:"}</span>
            {tools ? tools.map((tool) => <ToolCard key={tool.name} tool={tool} />) : <span className="c-hint">Loading…</span>}
          </div>
          <div className="c-choices" role="group" aria-label="What should the model do?">
            {(tools ?? []).map((tool) => (
              <button key={tool.name} type="button" className="c-choice" disabled={verdict?.ok} onClick={() => choose(tool.name)}>
                Use <strong>{tool.name}</strong>
              </button>
            ))}
            <button type="button" className="c-choice" disabled={verdict?.ok} onClick={() => choose(ALONE)}>
              Answer on my own
            </button>
          </div>
        </>
      )}
      <div aria-live="polite" className="c-stack-s">
        {verdict && !finished && <p className={verdict.ok ? "c-verdict ok" : "c-verdict"}>{verdict.text}</p>}
        {verdict?.ok && !finished && (
          <button type="button" className="c-btn c-btn-run" onClick={onward}>
            {round === rounds.length - 1 ? "Got it" : "Next choice"}
          </button>
        )}
        {finished && (
          <>
            <p className="c-win">You chose the way a model does.</p>
            <p className="c-note">
              <strong>Worth remembering:</strong> the {several ? "descriptions were" : "description you wrote in chapter 1 is"} the only thing the model had to go on. A vague description means a tool that never gets used, or gets used at the wrong time.
            </p>
          </>
        )}
      </div>
    </Step>
  );
}

function FillStep({ state }: { state: CourseState }) {
  const tool = useTool(state);
  const [values, setValues] = useState<Record<string, string>>(state.hostArgs);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    if (!tool) return;
    const args: Record<string, unknown> = {};
    for (const input of tool.inputs) {
      const raw = (values[input.name] ?? "").trim();
      if (raw === "" && input.required) return setProblem(`Fill in "${input.name}" from what the person typed.`);
      if (raw !== "") args[input.name] = input.type === "number" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
    }
    setBusy(true);
    setProblem(null);
    try {
      const exchange = await sendAsClient(state, "tools/call", { name: tool.name, arguments: args });
      const text = resultOf(exchange)?.content?.map((part: { text?: string }) => part.text ?? "").join("\n") ?? "";
      if (exchange.kind !== "ok") throw new Error(text || errorOf(exchange)?.message || "Your server couldn't answer.");
      // A model answers in its own words. For a list of projects, start the learner off with a sentence, not the raw list.
      const names = state.source === "github" && tool.name === state.toolName ? namesIn(text) : [];
      const answer = names.length > 0 ? `${String(args.username ?? "They")} has ${names.length} public ${names.length === 1 ? "project" : "projects"} on GitHub: ${listed(names)}.` : text;
      update({ hostArgs: values, hostResult: text, hostAnswer: answer });
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      state={state}
      title="Turn words into inputs"
      lead={
        <>
          The person typed a sentence, not a form. The model's next job is to pull out what <strong>{tool?.name ?? state.toolName}</strong> needs. You are still the model.
        </>
      }
      next="Next: answer the person"
    >
      <Said who="The person typed:" icon={<Person size={44} />} out>
        {state.ask}
      </Said>
      <form
        className="c-stack-s"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {(tool?.inputs ?? []).map((input) => (
          <div className="c-field" key={input.name}>
            <label htmlFor={`fill-${input.name}`}>{input.name}</label>
            <input
              id={`fill-${input.name}`}
              className="c-input"
              inputMode={input.type === "number" ? "decimal" : undefined}
              value={values[input.name] ?? ""}
              onChange={(e) => setValues({ ...values, [input.name]: e.target.value })}
              autoComplete="off"
            />
          </div>
        ))}
        {tool && tool.inputs.length === 0 && <p className="c-hint">This tool needs no inputs, so there is nothing to fill in.</p>}
        <button type="submit" className="c-btn c-btn-run" disabled={busy || !tool}>
          {busy ? "Sending…" : `Hand it to ${state.clientName}`}
        </button>
      </form>
      <div aria-live="polite" className="c-stack-s">
        {problem && (
          <p className="c-nudge" role="alert">
            {problem}
          </p>
        )}
        {state.hostResult && !problem && (
          <>
            <Answer from={state.serverName}>{state.hostResult}</Answer>
            <p className="c-note">
              <strong>What just happened:</strong> the model chose the tool and the inputs. Your client sent them as a <code className="c-tag">tools/call</code>. Your server ran the tool and sent back the result.
            </p>
          </>
        )}
      </div>
    </Step>
  );
}

function ReplyStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Answer the person"
      lead="The person never sees what the server sent back. The model reads it and writes the reply in its own words. Write yours."
      next="Next: watch the whole trip"
    >
      <Answer from={state.serverName}>{state.hostResult}</Answer>
      <div className="c-field">
        <label htmlFor="host-answer">Your reply to the person</label>
        <textarea id="host-answer" className="c-input" rows={3} value={state.hostAnswer} onChange={(e) => update({ hostAnswer: e.target.value })} />
        <span className="c-hint">You can pass the result along as it is, or add to it.</span>
      </div>
      <div className="c-chat" aria-label={`The chat in ${state.hostName}`}>
        <span className="c-chat-title">{state.hostName}</span>
        <p className="c-chat-line person">{state.ask}</p>
        <p className="c-chat-tool">Used {state.toolName}</p>
        <p className="c-chat-line app">{state.hostAnswer || "…"}</p>
      </div>
    </Step>
  );
}

function TripStep({ state }: { state: CourseState }) {
  const args = Object.entries(state.hostArgs)
    .filter(([, value]) => value.trim() !== "")
    .map(([key, value]) => `${key}: ${value}`)
    .join(", ");
  const moments: { icon: ReactNode; who: string; text: ReactNode }[] = [
    { icon: <Person size={40} />, who: "The person", text: <>types "{state.ask}"</> },
    {
      icon: <Model size={40} />,
      who: "The model",
      text: (
        <>
          reads the tool list, picks <strong>{state.toolName}</strong>
          {args ? <> and fills in {args}</> : null}
        </>
      ),
    },
    {
      icon: <Messenger size={40} />,
      who: state.clientName,
      text: (
        <>
          sends a <code className="c-tag">tools/call</code> to {state.serverName}
        </>
      ),
    },
    { icon: <Toolbox size={40} />, who: state.serverName, text: state.hostResult.includes("\n") ? "runs the tool and sends back the result" : <>runs the tool and sends back "{state.hostResult}"</> },
    { icon: <Model size={40} />, who: "The model", text: "reads the result and writes a reply" },
    { icon: <Person size={40} />, who: "The person", text: <>sees "{state.hostAnswer}"</> },
  ];
  const last = moments.length - 1;
  const [at, setAt] = useState(-1);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const play = () => {
    stop();
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setAt(last);
    setAt(0);
    timer.current = setInterval(() => {
      setAt((current) => {
        if (current >= last) {
          stop();
          return current;
        }
        return current + 1;
      });
    }, 1200);
  };

  return (
    <Step state={state} title="Watch the whole trip" lead="You've now done every job by hand. Here is the full journey of one request, using your own app, client and server." next="Finish chapter 3">
      <button type="button" className="c-btn c-btn-run" onClick={play}>
        {at < 0 ? "Play" : "Play again"}
      </button>
      <ol className="c-trip" aria-live="polite">
        {moments.map((moment, index) => (
          <li key={index} className={index === at && at < last ? "c-moment now" : index <= at ? "c-moment seen" : "c-moment"}>
            {moment.icon}
            <div className="c-stack-xs">
              <strong>{moment.who}</strong>
              <span>{moment.text}</span>
            </div>
          </li>
        ))}
      </ol>
      {at >= last && (
        <p className="c-note">
          <strong>That is MCP.</strong> Every AI app that uses tools makes this same trip, whether the tool says hello or books a flight.
        </p>
      )}
    </Step>
  );
}

function Done({ state }: { state: CourseState }) {
  return (
    <section className="c-card" aria-labelledby="done-title">
      <div className="c-stack-s">
        <div className="c-welcome-art" aria-hidden="true">
          <Toolbox size={64} />
          <Messenger size={64} />
          <AppBubble size={64} />
        </div>
        <h1 id="done-title" className="c-title">
          You built all three. That's MCP.
        </h1>
        <p className="c-lead">A server, a client and a host, each made by you. Here is the last set of words:</p>
      </div>
      <dl className="c-recap">
        <div>
          <dt>Host</dt>
          <dd>
            <strong>{state.hostName}</strong>: the AI app a person uses. It holds the model and the client.
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>The AI inside the host. It reads the tool list, chooses a tool, fills in the inputs and writes the reply.</dd>
        </div>
        <div>
          <dt>Client</dt>
          <dd>
            <strong>{state.clientName}</strong>: carries the model's request to a server and brings back the result.
          </dd>
        </div>
        <div>
          <dt>Server</dt>
          <dd>
            <strong>{state.serverName}</strong>: offers tools, and does the work when asked.
          </dd>
        </div>
      </dl>
      <div className="c-takehome">
        <div className="c-stack-xs">
          <h2 className="c-subtitle">What you can do now</h2>
          <p className="c-hint">Your server is real. Take it further with any of these. Each one adds to what you built.</p>
        </div>
        <ExtrasList state={state} />
      </div>
      <VideoCards title="Keep going on video" hint="You built all three pieces here. See the same ideas explained, then built in real Java code." />
      <div className="c-nav">
        <button type="button" className="c-btn c-btn-quiet c-btn-outline" onClick={() => goToHost(1)}>
          Go through chapter 3 again
        </button>
        <StartOver
          label="Start the course over"
          onDone={() => {
            startOver();
            window.location.hash = "#/";
          }}
        />
      </div>
    </section>
  );
}
