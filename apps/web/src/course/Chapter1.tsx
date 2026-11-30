import { useEffect, useRef, useState, type ReactNode } from "react";
import { ToolCard } from "./Chapter2";
import { YourTools } from "./Extras";
import { InputRows, Progress, RealMessages, StartOver, StepCard } from "./ui";
import { useStore } from "../lib/store";
import { gallery, learner } from "../runtime/instances";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { TakeHome } from "./TakeHome";
import { AppBubble, Arrow, Cloud, Messenger, Model, Person, Shell, Toolbox } from "./Shell";
import { DEMO_USER, SAVED_ON, SAVED_REPOS, askGithub, demoProject, listed, namesIn, troubleIn, troubleWords, writeReply, type Trouble } from "./github";
import {
  buildProject,
  CHAPTER_1_STEPS,
  course,
  DONE_STEP,
  GITHUB_START,
  GREETING_START,
  REPO_FIELDS,
  githubAsk,
  goTo,
  identifier,
  previewReply,
  problem,
  serverSlug,
  startOver,
  startWith,
  toArguments,
  update,
  type CourseInput,
  type CourseState,
  type RepoField,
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
  if (!state.opened) {
    return (
      <Shell chapter={1}>
        <div className="c-progress">
          <span className="c-progress-label">Before you build</span>
        </div>
        <Opener />
      </Shell>
    );
  }
  return (
    <Shell chapter={1}>
      <Progress step={state.step} total={CHAPTER_1_STEPS} label={state.step > 1 ? state.serverName : undefined} />
      {state.step === 1 && <NameStep state={state} />}
      {state.step === 2 && <ToolStep state={state} />}
      {state.step === 3 && <InputsStep state={state} />}
      {state.step === 4 && <SourceStep state={state} />}
      {state.step === 5 && <TryStep state={state} />}
      {state.step === 6 && <BreakStep state={state} />}
    </Shell>
  );
}

function Step({ state, title, lead, next, canFinish = true, onBack, children }: { state: CourseState; title: string; lead: ReactNode; next: string; canFinish?: boolean; onBack?: () => void; children: ReactNode }) {
  return (
    <StepCard
      title={title}
      lead={lead}
      next={canFinish ? next : undefined}
      onBack={onBack ?? (state.step > 1 ? () => goTo(state.step - 1) : undefined)}
      onNext={() => goTo(state.step + 1)}
      blocker={() => problem(state, state.step)}
    >
      {children}
    </StepCard>
  );
}

/** Plays a list of moments one after another. `at` is the moment showing now, or -1 before the first play. */
function useTrip(last: number) {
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
    }, 1000);
  };
  return { at, play, done: at >= last };
}

interface Moment {
  icon: ReactNode;
  who: string;
  text: ReactNode;
}

function Trip({ moments, at }: { moments: Moment[]; at: number }) {
  const last = moments.length - 1;
  return (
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
  );
}

const textOf = (exchange: Exchange): string => {
  const content = resultOf(exchange)?.content;
  return Array.isArray(content) ? content.map((part: { text?: string }) => part.text ?? "").join("\n") : "";
};

/* ---------- Before step 1: an AI app without a server, then with one ---------- */

type OpenerPhase = "start" | "alone" | "plugged" | "asking" | "answered";

function Opener() {
  const [phase, setPhase] = useState<OpenerPhase>("start");
  const [reply, setReply] = useState<{ text: string; saved: boolean; exchange?: Exchange } | null>(null);
  const question = githubAsk(DEMO_USER);
  const tool = GITHUB_START.toolName;

  const moments: Moment[] = [
    { icon: <AppBubble size={40} />, who: "The AI app", text: <>can't answer by itself, so it asks the server to run <strong>{tool}</strong></> },
    { icon: <Toolbox size={40} />, who: "The server", text: "asks GitHub for the list of projects" },
    { icon: <Cloud size={40} />, who: "GitHub", text: "sends the list back to the server" },
    { icon: <AppBubble size={40} />, who: "The AI app", text: "reads the list and answers the person" },
  ];
  const trip = useTrip(moments.length - 1);

  const askAgain = async () => {
    setPhase("asking");
    let answer: { text: string; saved: boolean; exchange?: Exchange };
    try {
      const runtime = gallery();
      await runtime.load(demoProject(), "demo-server");
      const exchange = await runtime.send("tools/call", { name: tool, arguments: { username: DEMO_USER } }, "host");
      if (exchange.kind !== "ok") throw new Error(textOf(exchange));
      answer = { text: textOf(exchange), saved: false, exchange };
    } catch {
      // GitHub could not be reached. The story still needs an answer, so use the saved one and say so.
      answer = { text: writeReply(SAVED_REPOS, [...GITHUB_START.fields], DEMO_USER), saved: true };
    }
    setReply(answer);
    setPhase("answered");
    trip.play();
  };

  const names = reply ? namesIn(reply.text) : [];
  const start = () => {
    update({ opened: true });
    globalThis.scrollTo?.({ top: 0 });
  };

  return (
    <section className="c-card" aria-labelledby="step-title">
      <div className="c-stack-s">
        <h1 id="step-title" className="c-title">
          An AI app can only talk
        </h1>
        <p className="c-lead">It knows a lot, but it can't go and look anything up. Ask this one about some real projects on GitHub, a website where people share code.</p>
      </div>

      <div className="c-chat" aria-live="polite" aria-label="A pretend AI app">
        <span className="c-chat-title">A pretend AI app{phase === "start" || phase === "alone" ? "" : " · with a server"}</span>
        <p className="c-chat-line person">{question}</p>
        {phase === "alone" && <p className="c-chat-line app">I can't look that up. I only know what I learned in training, and I have no way to reach GitHub.</p>}
        {phase === "plugged" && <p className="c-chat-line app c-chat-wait">…</p>}
        {phase === "asking" && <p className="c-chat-tool">Asking the server…</p>}
        {phase === "answered" && trip.done && reply && (
          <>
            <p className="c-chat-tool">Used {tool}</p>
            <p className="c-chat-line app">{names.length > 0 ? `${DEMO_USER} has ${names.length} public projects on GitHub: ${listed(names)}.` : reply.text}</p>
          </>
        )}
      </div>

      {phase === "start" && (
        <button type="button" className="c-btn c-btn-run" onClick={() => setPhase("alone")}>
          Ask
        </button>
      )}

      {phase === "alone" && (
        <>
          <p className="c-note">
            <strong>That is every AI app on its own.</strong> It can write and reason, but it can't reach a website, a file or a database. Something has to do that for it.
          </p>
          <button type="button" className="c-btn c-btn-run" onClick={() => setPhase("plugged")}>
            Give it a server
          </button>
        </>
      )}

      {(phase === "plugged" || phase === "asking") && (
        <>
          <div className="c-picture c-picture-3">
            <div className="c-picture-side">
              <AppBubble />
              <strong>The AI app</strong>
              <span>Asks for help</span>
            </div>
            <Arrow />
            <div className="c-picture-side">
              <Toolbox />
              <strong>A server</strong>
              <span>Knows how to ask GitHub</span>
            </div>
            <Arrow />
            <div className="c-picture-side">
              <Cloud />
              <strong>GitHub</strong>
              <span>Has the projects</span>
            </div>
          </div>
          <button type="button" className="c-btn c-btn-run" disabled={phase === "asking"} onClick={() => void askAgain()}>
            {phase === "asking" ? "Asking…" : "Ask again"}
          </button>
        </>
      )}

      {phase === "answered" && reply && (
        <>
          <Trip moments={moments} at={trip.at} />
          {trip.done && (
            <>
              <p className="c-note">
                <strong>Same AI app, same question.</strong> The only new thing is the server. It did one job: ask GitHub and pass the answer back. That is what you are about to build.
              </p>
              <p className="c-hint">
                {reply.saved
                  ? `The AI app here is pretend: its words are scripted. GitHub couldn't be reached just now, so the project list is one saved on ${SAVED_ON}.`
                  : "The AI app here is pretend: its words are scripted. The project list is real, fetched from GitHub a moment ago."}
              </p>
              {reply.exchange && <RealMessages exchange={reply.exchange} note="What the AI app sent to the server and what came back. You don't need to read it yet. Chapter 2 explains it." />}
            </>
          )}
        </>
      )}

      <div className="c-nav">
        {phase === "answered" && trip.done ? (
          <button type="button" className="c-btn c-btn-primary" onClick={start}>
            Build that server
          </button>
        ) : (
          <button type="button" className="c-btn c-btn-quiet" onClick={start}>
            Skip to building
          </button>
        )}
      </div>
    </section>
  );
}

/* ---------- The steps ---------- */

function NameStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      title="Let's build your first server"
      lead={
        <>
          A <strong>server</strong> is the helper that lets an AI app reach something outside itself. Yours starts with a name.
        </>
      }
      next="Next: add a tool"
      onBack={() => update({ opened: false })}
    >
      <div className="c-picture">
        <div className="c-picture-side">
          <AppBubble />
          <strong>An AI app</strong>
          <span>"{githubAsk(DEMO_USER)}"</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Toolbox />
          <strong>Your server</strong>
          <span>Asks GitHub, and passes the list back</span>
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
  const github = state.source === "github";
  return (
    <Step
      state={state}
      title="Teach it one skill"
      lead={
        <>
          A skill your server has is called a <strong>tool</strong>. Each tool does one job. {github ? "This one lists someone's projects on GitHub." : "This one says hello to someone."} Change the words if you like.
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
        <label htmlFor="tool-description">What does it do, and when should it be used?</label>
        <textarea id="tool-description" className="c-input" rows={3} value={state.toolDescription} onChange={(e) => update({ toolDescription: e.target.value })} />
        <span className="c-hint">Write this for the AI. These words are all it will know about your tool. In step 5 you will be the AI, with only this to go on.</span>
      </div>
      <button type="button" className="c-btn c-btn-quiet c-btn-outline c-btn-small" onClick={() => startWith(github ? GREETING_START : GITHUB_START)}>
        {github ? "Start simpler: a greeting tool" : "Use the GitHub tool instead"}
      </button>
    </Step>
  );
}

function InputsStep({ state }: { state: CourseState }) {
  const github = state.source === "github";
  const change = (inputs: CourseInput[]) => {
    // The person's request names the same user as the example, until the learner writes their own request.
    const before = state.inputs.find((input) => input.name === "username")?.example ?? "";
    const after = inputs.find((input) => input.name === "username")?.example.trim() ?? "";
    const follows = github && after !== "" && state.ask === githubAsk(before);
    update(follows ? { inputs, ask: githubAsk(after) } : { inputs });
  };
  return (
    <Step
      state={state}
      title="What does it need to know?"
      lead={
        <>
          Your <strong>{state.toolName || "tool"}</strong> tool says it does this: "{state.toolDescription.trim()}" What does it have to be told before it can? Each thing a tool needs is called an <strong>input</strong>.
        </>
      }
      next="Next: where the answer comes from"
    >
      <InputRows inputs={state.inputs} onChange={change} />
      {github && <p className="c-hint">To list someone's projects, the tool needs to know whose. If you have a GitHub account, put your own username in the example.</p>}
    </Step>
  );
}

type Preview = { text: string; saved: boolean } | { trouble: Trouble } | null;

function SourceStep({ state }: { state: CourseState }) {
  const github = state.source === "github";
  return (
    <Step
      state={state}
      title="Where does it get the answer?"
      lead="When your tool is used, it has to come up with a reply. It can go and ask a real service, or it can always fill in the same sentence."
      next="Next: try it"
    >
      <div className="c-segment" role="group" aria-label="Where the answer comes from">
        <button type="button" className={github ? "c-segment-btn on" : "c-segment-btn"} aria-pressed={github} onClick={() => update({ source: "github" })}>
          Ask GitHub
        </button>
        <button type="button" className={github ? "c-segment-btn" : "c-segment-btn on"} aria-pressed={!github} onClick={() => update({ source: "sentence" })}>
          A fixed sentence
        </button>
      </div>
      {github ? <AskGithub state={state} /> : <Sentence state={state} />}
    </Step>
  );
}

function AskGithub({ state }: { state: CourseState }) {
  const input = state.inputs.find((candidate) => candidate.name === "username" && candidate.type === "string");
  const username = input?.example.trim() || DEMO_USER;
  const [found, setFound] = useState<{ username: string; result: Awaited<ReturnType<typeof askGithub>> } | null>(null);

  useEffect(() => {
    if (!input) return;
    let live = true;
    void askGithub(username).then((result) => live && setFound({ username, result }));
    return () => {
      live = false;
    };
  }, [username, Boolean(input)]);

  if (!input) {
    return (
      <p className="c-nudge" role="alert">
        {problem(state, 4)}
      </p>
    );
  }

  const result = found?.username === username ? found.result : null;
  let preview: Preview = null;
  if (result && "repos" in result) preview = { text: writeReply(result.repos, state.fields, username), saved: false };
  else if (result && result.trouble !== "missing" && username.toLowerCase() === DEMO_USER) preview = { text: writeReply(SAVED_REPOS, state.fields, username), saved: true };
  else if (result) preview = { trouble: result.trouble };

  const toggle = (id: RepoField) => update({ fields: state.fields.includes(id) ? state.fields.filter((field) => field !== id) : [...state.fields, id] });

  return (
    <>
      <fieldset className="c-ticks">
        <legend>What should it send back about each project?</legend>
        <label className="c-tick">
          <input type="checkbox" checked disabled />
          Name
        </label>
        {REPO_FIELDS.map((field) => (
          <label key={field.id} className="c-tick">
            <input type="checkbox" checked={state.fields.includes(field.id)} onChange={() => toggle(field.id)} />
            {field.label}
          </label>
        ))}
      </fieldset>
      <div className="c-preview" aria-live="polite">
        <span className="c-hint">
          Asked for <strong>{username}</strong>, it would reply:
        </span>
        {!preview && <p className="c-bubble">Asking GitHub…</p>}
        {preview && "text" in preview && <p className="c-bubble c-bubble-list">{preview.text}</p>}
        {preview && "trouble" in preview && (
          <p className="c-nudge" role="alert">
            {troubleWords(preview.trouble, username)}
            {preview.trouble === "missing" ? " You can change the example one step back." : " Your tool is still set up correctly, and you can carry on."}
          </p>
        )}
        {preview && "text" in preview && preview.saved && <span className="c-hint">GitHub couldn't be reached just now, so this list is one saved on {SAVED_ON}.</span>}
      </div>
      <p className="c-note">
        <strong>Nobody typed this list in.</strong> Your tool asks GitHub every time it is used, so the reply is always up to date. Sending back only what is needed keeps it short for the AI to read.
      </p>
    </>
  );
}

function Sentence({ state }: { state: CourseState }) {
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
    <>
      <div className="c-field">
        <label htmlFor="reply">The sentence</label>
        <textarea id="reply" ref={box} className="c-input" rows={3} value={state.reply} onChange={(e) => update({ reply: e.target.value })} />
        {named.length > 0 && (
          <div className="c-chips">
            <span className="c-hint">Tap to drop an input into the sentence:</span>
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
      <p className="c-note">
        <strong>This tool only knows what you type here.</strong> It is the simplest kind. Most real tools go and fetch something instead.
      </p>
    </>
  );
}

/** The tool as an AI sees it: a name, a description and the inputs. Nothing else. */
function ToolAsSeen({ state, description }: { state: CourseState; description?: string }) {
  return (
    <div className="c-preview">
      <span className="c-hint">All the AI can see of your server:</span>
      <ToolCard tool={{ name: state.toolName, description: description ?? state.toolDescription.trim(), inputs: state.inputs.map((input) => ({ name: input.name, type: input.type === "number" ? "number" : "text", hint: "", required: true })) }} />
    </div>
  );
}

function PersonSays({ words }: { words: string }) {
  return (
    <div className="c-answer">
      <Person size={44} />
      <div className="c-stack-xs">
        <span className="c-hint">A person types into an AI app:</span>
        <div className="c-bubble c-bubble-person">{words}</div>
      </div>
    </div>
  );
}

interface RunResult {
  ok: boolean;
  text: string;
  /** Set when the server answered but GitHub did not give a list. */
  trouble?: Trouble;
  exchange?: Exchange;
  args: Record<string, unknown>;
}

function TryStep({ state }: { state: CourseState }) {
  const github = state.source === "github";
  const [choice, setChoice] = useState<"tool" | "alone" | null>(state.ran ? "tool" : null);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(state.inputs.map((input) => [input.name, input.example])));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const shown = result?.ok ? result : null;
  const told = shown
    ? Object.entries(shown.args)
        .map(([key, value]) => `${key} = ${value}`)
        .join(", ")
    : "";
  const moments: Moment[] = [
    { icon: <Person size={40} />, who: "The person", text: <>types "{state.ask}"</> },
    {
      icon: <Model size={40} />,
      who: "The AI",
      text: (
        <>
          reads your description and picks <strong>{state.toolName}</strong>
          {told ? <>, with {told}</> : null}
        </>
      ),
    },
    {
      icon: <Messenger size={40} />,
      who: "A request",
      text: (
        <>
          travels to <strong>{state.serverName}</strong>: "run {state.toolName}"
        </>
      ),
    },
    { icon: <Toolbox size={40} />, who: state.serverName, text: shown?.trouble ? "asks GitHub, but gets no list back this time" : github ? "asks GitHub, and writes one line for each project it gets back" : "fills the input into its sentence" },
    { icon: <Model size={40} />, who: "The AI", text: "gets the result below, and can now answer the person" },
  ];
  const trip = useTrip(moments.length - 1);

  const run = async () => {
    const fail = (text: string) => setResult({ ok: false, text, args: {} });
    const empty = state.inputs.find((input) => !(values[input.name] ?? "").trim());
    if (empty) return fail(`Fill in "${empty.name}" first.`);
    const built = buildProject(state);
    if (!built.ok) return fail(built.issues[0]?.message ?? "Something in your server isn't valid yet. Go back and check each step.");
    setBusy(true);
    try {
      const args = toArguments(state.inputs, values);
      const runtime = learner();
      await runtime.load(built.project, state.serverName);
      const exchange = await runtime.send("tools/call", { name: state.toolName, arguments: args }, "tester");
      const text = textOf(exchange);
      if (exchange.kind === "ok") {
        setResult({ ok: true, text, exchange, args });
      } else if (github && exchange.kind === "tool-error") {
        const trouble = troubleIn(text);
        const username = String(args.username ?? "");
        // A wrong username is for the learner to fix. If GitHub is out of reach, the server still did its job.
        if (trouble === "missing") return fail(troubleWords(trouble, username));
        setResult({ ok: true, text: troubleWords(trouble, username), trouble, exchange, args });
      } else {
        return fail(text || errorOf(exchange)?.message || "Your server couldn't answer. Go back and check each step.");
      }
      update({ ran: true });
      trip.play();
    } catch (error) {
      fail((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      state={state}
      title="Be the AI, then watch it work"
      lead="An AI app never looks inside your server. It sees what a person typed, and your tool's name and description. For a moment, you are the AI."
      next="Next: break it"
      canFinish={state.ran}
    >
      <PersonSays words={state.ask} />
      <ToolAsSeen state={state} />
      {choice !== "tool" && (
        <div className="c-choices" role="group" aria-label="What should the AI do?">
          <button type="button" className="c-choice" onClick={() => setChoice("tool")}>
            Use <strong>{state.toolName}</strong>
          </button>
          <button type="button" className="c-choice" onClick={() => setChoice("alone")}>
            Answer on my own
          </button>
        </div>
      )}
      <div aria-live="polite" className="c-stack-s">
        {choice === "alone" && <p className="c-verdict">{github ? "An AI can't see GitHub, so it would be making the answer up. The description on the card says this tool is for exactly this. Pick the tool." : "It could try. But the card says there is a tool for exactly this, so a careful AI uses it. Pick the tool."}</p>}
        {choice === "tool" && (
          <p className="c-verdict ok">
            Right. The description fits the request, so the AI reaches for the tool. It also works out the {state.inputs.length === 1 ? "input" : "inputs"} from what the person typed. Check {state.inputs.length === 1 ? "it" : "them"}, then send.
          </p>
        )}
      </div>

      {choice === "tool" && (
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
                spellCheck={false}
              />
            </div>
          ))}
          <button type="submit" className="c-btn c-btn-run" disabled={busy}>
            {busy ? "Sending…" : shown ? "Send it again" : "Send it to my server"}
          </button>
        </form>
      )}

      <div aria-live="polite" className="c-stack-s">
        {result && !result.ok && (
          <p className="c-nudge" role="alert">
            {result.text}
          </p>
        )}
        {shown && (
          <>
            <Trip moments={moments} at={trip.at} />
            {trip.done && (
              <>
                <div className="c-answer">
                  <Toolbox size={44} />
                  <div className="c-stack-xs">
                    <span className="c-hint">The result {state.serverName} sent back:</span>
                    <p className={shown.trouble ? "c-bubble" : "c-bubble c-bubble-list"}>{shown.text}</p>
                  </div>
                </div>
                <p className="c-note">
                  <strong>What just happened:</strong>{" "}
                  {shown.trouble
                    ? "your server was asked, it asked GitHub, and it passed GitHub's answer back. This time GitHub gave no list, and your server reported that honestly. Try again later to see the projects."
                    : github
                      ? "you typed none of that reply. Your server was asked, it asked GitHub, and it sent back what it found. An AI app does the first two parts for real, and your server does the rest."
                      : "your server was asked to run a tool, filled the input into your sentence and sent it back. An AI app does the asking for real."}
                </p>
                {shown.exchange && <RealMessages exchange={shown.exchange} note="This is exactly what was sent to your server and what it sent back. You don't need to read it yet. Chapter 2 explains it." />}
              </>
            )}
          </>
        )}
      </div>
    </Step>
  );
}

const VAGUE = "Does stuff.";

function BreakStep({ state }: { state: CourseState }) {
  const [verdict, setVerdict] = useState<"use" | "unsure" | null>(state.sawVague ? "unsure" : null);
  const seen = state.sawVague;
  const words = state.toolDescription.trim();
  const clear = words.length >= 20 && words.split(/\s+/).length >= 4;
  const choose = (choice: "use" | "unsure") => {
    setVerdict(choice);
    if (choice === "unsure") update({ sawVague: true });
  };
  return (
    <Step
      state={state}
      title="Now break it"
      lead="Same person, same question, same server. Only the description has changed. You are the AI again, and you have never seen this tool before."
      next="Finish chapter 1"
      canFinish={seen}
    >
      <PersonSays words={state.ask} />
      {!seen && (
        <>
          <ToolAsSeen state={state} description={VAGUE} />
          <div className="c-choices" role="group" aria-label="What should the AI do?">
            <button type="button" className="c-choice" onClick={() => choose("use")}>
              Use <strong>{state.toolName}</strong>
            </button>
            <button type="button" className="c-choice" onClick={() => choose("unsure")}>
              I can't tell what it does
            </button>
          </div>
        </>
      )}
      <div aria-live="polite" className="c-stack-s">
        {verdict === "use" && !seen && <p className="c-verdict">You know what it does because you built it. An AI has only the two words on the card. Look again as if you had never seen this tool.</p>}
        {seen && (
          <>
            <p className="c-verdict ok">
              Right. With "{VAGUE}" an AI has no reason to pick this tool, so the person gets no answer. Your server still works perfectly. Nobody uses it.
            </p>
            <div className="c-field">
              <label htmlFor="fix-description">Put it right: what does it do, and when should it be used?</label>
              <textarea id="fix-description" className="c-input" rows={3} value={state.toolDescription} onChange={(e) => update({ toolDescription: e.target.value, ran: state.ran })} />
            </div>
            <ToolAsSeen state={state} />
            <p className={clear ? "c-win" : "c-nudge"}>{clear ? "Now an AI can tell what it is for." : "Still too short for an AI to go on. Say what it does and when to use it."}</p>
            <p className="c-note">
              <strong>Worth remembering:</strong> the description is the only thing an AI knows about a tool. Writing it well is as much a part of building a server as making the tool work.
            </p>
          </>
        )}
      </div>
    </Step>
  );
}

function Done({ state }: { state: CourseState }) {
  const github = state.source === "github";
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
            <strong>{state.serverName}</strong>: a helper that lets AI apps reach something outside themselves.
          </dd>
        </div>
        <div>
          <dt>Tool</dt>
          <dd>
            <strong>{state.toolName}</strong>: one job your server can do. Its description is how an AI knows when to use it.
          </dd>
        </div>
        <div>
          <dt>Inputs</dt>
          <dd>{state.inputs.length > 0 ? <><strong>{state.inputs.map((input) => input.name).join(", ")}</strong>: what the tool needs to do its job.</> : "None. Your tool needs nothing to do its job."}</dd>
        </div>
        <div>
          <dt>Result</dt>
          <dd>{github ? "What your tool sends back: here, a list it fetched from GitHub when it was asked." : "What your tool sends back: here, your sentence with the input filled in."}</dd>
        </div>
      </dl>
      <div className="c-next">
        <strong>Use it for real</strong>
        <span>So far you played the AI. Download your server below, run it on your computer, and a real AI app such as Claude Code, VS Code or Cursor will pick your tool by itself.</span>
        <div className="c-nav">
          <a className="c-btn c-btn-primary" href="#/connect">
            Use it in a real AI app
          </a>
        </div>
      </div>
      <TakeHome state={state} kind="server" />
      <YourTools state={state} />
      <div className="c-next">
        <strong>Next: build a client</strong>
        <span>Just now, this page carried the request to your server for you. In chapter 2 you build the piece that does the carrying.</span>
      </div>
      <div className="c-nav">
        <a className="c-btn c-btn-primary" href="#/client">
          Start chapter 2
        </a>
        <button type="button" className="c-btn c-btn-quiet c-btn-outline" onClick={() => goTo(1)}>
          Change my server
        </button>
        <StartOver label="Start over" onDone={startOver} />
      </div>
    </section>
  );
}
