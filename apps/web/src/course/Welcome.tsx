import { VideoCards } from "../kagitha/VideoCards";
import { useStore } from "../lib/store";
import { ExtrasList } from "./Extras";
import { AppBubble, Messenger, Shell, Toolbox } from "./Shell";
import { CLIENT_DONE_STEP, course, DONE_STEP, HOST_DONE_STEP } from "./state";

export function Welcome() {
  const state = useStore(course, (s) => s);
  const step = state.step;
  const clientStep = useStore(course, (s) => s.clientStep);
  const started = step > 1;
  const finished = step >= DONE_STEP;
  const hostStep = useStore(course, (s) => s.hostStep);
  const clientFinished = finished && clientStep >= CLIENT_DONE_STEP;
  const hostFinished = clientFinished && hostStep >= HOST_DONE_STEP;
  const go = !finished
    ? { href: "#/learn", label: started ? "Carry on where I left off" : "Start chapter 1" }
    : !clientFinished
      ? { href: "#/client", label: clientStep > 1 ? "Carry on with chapter 2" : "Start chapter 2" }
      : !hostFinished
        ? { href: "#/host", label: hostStep > 1 ? "Carry on with chapter 3" : "Start chapter 3" }
        : { href: "#/host", label: "See what I built" };

  return (
    <Shell chapter={null}>
      <div className="c-welcome">
        <div className="c-welcome-art" aria-hidden="true">
          <Toolbox size={84} />
          <Messenger size={84} />
          <AppBubble size={84} />
        </div>
        <h1 className="c-title c-title-xl">Learn MCP by building it</h1>
        <p className="c-lead">
          MCP is how AI apps get new abilities, like checking the weather or reading your files. You'll build each piece yourself, one small step at a
          time. No setup, and no experience needed.
        </p>
        <a className="c-btn c-btn-primary" href={go.href}>
          {go.label}
        </a>
        <p className="c-hint">About 5 minutes a chapter. It all runs in this browser tab.</p>

        <ol className="c-plan">
          <li className="c-plan-item">
            <span className="c-plan-n">1</span>
            <div>
              <strong>Build a server</strong>
              <span>The helper that does something useful.</span>
            </div>
            {finished ? <a href="#/learn">Done · open</a> : null}
          </li>
          <li className={finished ? "c-plan-item" : "c-plan-item later"}>
            <span className="c-plan-n">2</span>
            <div>
              <strong>Build a client</strong>
              <span>The messenger that talks to your server.</span>
            </div>
            {clientFinished ? <a href="#/client">Done · open</a> : finished ? null : <em>After chapter 1</em>}
          </li>
          <li className={clientFinished ? "c-plan-item" : "c-plan-item later"}>
            <span className="c-plan-n">3</span>
            <div>
              <strong>Build a host</strong>
              <span>The AI app that puts it all to work.</span>
            </div>
            {hostFinished ? <a href="#/host">Done · open</a> : clientFinished ? null : <em>After chapter 2</em>}
          </li>
        </ol>
        <div className="c-after">
          <div className="c-stack-xs">
            <h2 className="c-subtitle">{hostFinished ? "What's next" : "More to explore"}</h2>
            {!finished && <p className="c-hint">Know MCP already? Real servers are open now. The other three build on the server you make in chapter 1.</p>}
          </div>
          <ExtrasList state={state} />
        </div>
        <div className="c-after">
          <VideoCards title="Prefer to watch?" hint="The same ideas on video, from the kagitha YouTube channel." />
        </div>
      </div>
    </Shell>
  );
}
