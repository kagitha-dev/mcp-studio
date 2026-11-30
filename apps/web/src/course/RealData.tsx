/** An extra after chapter 1: a tool whose answer comes from a live service on the internet. */
import { useState, type ReactNode } from "react";
import { useStore } from "../lib/store";
import { learner } from "../runtime/instances";
import { errorOf, resultOf, type Exchange } from "../runtime/runtime";
import { ToolCard } from "./Chapter2";
import { AppBubble, Arrow, Cloud, Shell, Toolbox } from "./Shell";
import { DATA_DONE_STEP, DATA_STEPS, WEATHER, allTools, buildProject, clientUnlocked, course, dataProblem, goToData, hasWeather, hostUnlocked, update, weatherTool, type CourseState } from "./state";
import { TakeHome } from "./TakeHome";
import { Progress, RealMessages, StepCard } from "./ui";

export function RealData() {
  const state = useStore(course, (s) => s);
  if (!clientUnlocked(state)) {
    return (
      <Shell chapter={null} part="service">
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your server first</h1>
            <p className="c-lead">This adds a tool to a server you already have. Finish chapter 1, then come back here.</p>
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
  // Someone who removed the tool afterwards starts this extra again.
  const step = state.dataStep >= DATA_DONE_STEP && !hasWeather(state) ? 1 : state.dataStep;
  if (step >= DATA_DONE_STEP) {
    return (
      <Shell chapter={null} part="service">
        <Done state={state} />
      </Shell>
    );
  }
  return (
    <Shell chapter={null} part="service">
      <Progress step={step} total={DATA_STEPS} label={state.serverName} />
      {step === 1 && <WhyStep state={state} />}
      {step === 2 && <AddStep state={state} />}
      {step === 3 && <RunStep state={state} />}
    </Shell>
  );
}

function Step({ state, step, title, lead, next, children }: { state: CourseState; step: number; title: string; lead: ReactNode; next: string; children: ReactNode }) {
  return (
    <StepCard title={title} lead={lead} next={next} onBack={step > 1 ? () => goToData(step - 1) : undefined} onNext={() => goToData(step + 1)} blocker={() => dataProblem(state, step)}>
      {children}
    </StepCard>
  );
}

function WhyStep({ state }: { state: CourseState }) {
  return (
    <Step
      state={state}
      step={1}
      title="Tools can fetch real things"
      lead={
        <>
          {state.source === "github" ? (
            <>
              Your <strong>{state.toolName}</strong> tool already goes and gets something: it asks GitHub. A service on the internet that a program can ask is called an <strong>API</strong>. Here is a second one, for the weather.
            </>
          ) : (
            <>
              Your <strong>{state.toolName}</strong> tool always fills in the same sentence. Most real tools go and get something: today's weather, an order, a file. They ask another service on the internet, called an <strong>API</strong>.
            </>
          )}
        </>
      }
      next="Next: add a weather tool"
    >
      <div className="c-picture c-picture-3">
        <div className="c-picture-side">
          <AppBubble />
          <strong>An AI app</strong>
          <span>"Is it hot in Pune?"</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Toolbox />
          <strong>{state.serverName}</strong>
          <span>Asks the weather service</span>
        </div>
        <Arrow />
        <div className="c-picture-side">
          <Cloud />
          <strong>A weather service</strong>
          <span>Knows today's weather</span>
        </div>
      </div>
      <p className="c-note">
        <strong>This is why MCP matters.</strong> A model only knows what it was trained on. A tool like this hands it facts from right now.
      </p>
    </Step>
  );
}

function AddStep({ state }: { state: CourseState }) {
  const added = state.extraTools.find((tool) => tool.kind === "weather");
  const tool = added ?? weatherTool(allTools(state).map((other) => other.name));
  const add = () => update({ extraTools: [...state.extraTools, tool] });
  return (
    <Step
      state={state}
      step={2}
      title="Add a weather tool"
      lead="This one is ready-made, so you can see how it works. It has a name, a description and an input, like your first tool. Only the reply is different: it comes from the internet."
      next="Next: try it"
    >
      <div className="c-preview">
        <span className="c-hint">The new tool:</span>
        <ToolCard tool={{ name: tool.name, description: tool.description, inputs: [{ name: "city", type: "text", hint: "", required: true }] }} />
      </div>
      <ol className="c-how">
        <li>
          <strong>Find the city.</strong> Your server asks the weather service where the city is on the map.
        </li>
        <li>
          <strong>Ask for the weather there.</strong> It asks again, this time for the temperature and wind at that spot.
        </li>
        <li>
          <strong>Write the reply.</strong> It drops the two numbers into a sentence and sends that back as the result.
        </li>
      </ol>
      <details className="c-details">
        <summary>Curious? See the two addresses it asks</summary>
        <p className="c-hint">An API is asked through a web address, the same kind you type into a browser. The city goes into the first one. The answer to the first goes into the second.</p>
        <span className="c-code-label">1. Find the city</span>
        <pre className="c-code">{`${WEATHER.findPlace}?name=Pune&count=1`}</pre>
        <span className="c-code-label">2. Ask for the weather there</span>
        <pre className="c-code">{`${WEATHER.forecast}?latitude=18.52&longitude=73.86&current=temperature_2m,wind_speed_10m`}</pre>
      </details>
      {added ? (
        <p className="c-win">
          Added. {state.serverName} now has {allTools(state).length} tools.
        </p>
      ) : (
        <button type="button" className="c-btn c-btn-run" onClick={add}>
          Add {tool.name} to my server
        </button>
      )}
    </Step>
  );
}

function RunStep({ state }: { state: CourseState }) {
  const tool = state.extraTools.find((other) => other.kind === "weather");
  const [city, setCity] = useState("Pune");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; exchange?: Exchange } | null>(null);

  const run = async () => {
    if (!tool) return;
    if (!city.trim()) return setResult({ ok: false, text: "Type a city first." });
    const built = buildProject(state);
    if (!built.ok) return setResult({ ok: false, text: built.issues[0]?.message ?? "Something in your server isn't valid yet." });
    setBusy(true);
    try {
      const runtime = learner();
      await runtime.load(built.project, state.serverName);
      const exchange = await runtime.send("tools/call", { name: tool.name, arguments: { city: city.trim() } }, "tester");
      const text = resultOf(exchange)?.content?.map((part: { text?: string }) => part.text ?? "").join("\n") ?? "";
      const ok = exchange.kind === "ok";
      setResult({ ok, text: ok ? text : `The weather service couldn't be reached. Check your internet connection and try again. (${text || errorOf(exchange)?.message || "no answer"})`, exchange });
      // "I couldn't find that place" is a fair answer, but not yet real data.
      if (ok && text.startsWith("It is")) update({ weatherRan: true });
    } catch (error) {
      setResult({ ok: false, text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      state={state}
      step={3}
      title="Ask about a real place"
      lead={
        <>
          Run <strong>{tool?.name}</strong> with any city. Your server will go and ask the weather service, right now.
        </>
      }
      next="Finish"
    >
      <form
        className="c-stack-s"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <div className="c-field">
          <label htmlFor="weather-city">city</label>
          <input id="weather-city" className="c-input" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="off" />
        </div>
        <button type="submit" className="c-btn c-btn-run" disabled={busy || !tool}>
          {busy ? "Asking…" : "Run my tool"}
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
            {state.weatherRan && <p className="c-win">That came from the internet a moment ago. Try another city.</p>}
            {result.exchange && <RealMessages exchange={result.exchange} note="The request and the result look the same as for your first tool. A client can't tell that this one went to the internet: it only sees the result." />}
          </>
        )}
      </div>
      <p className="c-hint">
        Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a>. Free, with no sign-up.
      </p>
    </Step>
  );
}

function Done({ state }: { state: CourseState }) {
  const tools = allTools(state);
  return (
    <section className="c-card" aria-labelledby="done-title">
      <div className="c-stack-s">
        <Cloud size={84} />
        <h1 id="done-title" className="c-title">
          Your server now fetches real data.
        </h1>
        <p className="c-lead">
          <strong>{state.serverName}</strong> has {tools.length} tools: {tools.map((tool) => tool.name).join(", ")}.
        </p>
      </div>
      <dl className="c-recap">
        <div>
          <dt>API</dt>
          <dd>A service on the internet that a program can ask questions. Your tool asked one for the weather.</dd>
        </div>
        <div>
          <dt>Result</dt>
          <dd>Still just the reply your tool sends back. The client and the model never see where it came from.</dd>
        </div>
      </dl>
      <TakeHome state={state} kind="server" />
      <div className="c-next">
        <strong>See the model choose</strong>
        <span>With more than one tool, "be the model" in chapter 3 becomes a real choice: which tool fits what the person typed?</span>
      </div>
      <div className="c-nav">
        {hostUnlocked(state) ? (
          <a className="c-btn c-btn-primary" href="#/host" onClick={() => update({ hostStep: 4 })}>
            Be the model again
          </a>
        ) : (
          <a className="c-btn c-btn-primary" href="#/client">
            Carry on with the course
          </a>
        )}
        <a className="c-btn c-btn-quiet c-btn-outline" href="#/connect">
          Use it in a real AI app
        </a>
        <button type="button" className="c-btn c-btn-quiet" onClick={() => goToData(1)}>
          Go through it again
        </button>
      </div>
    </section>
  );
}
