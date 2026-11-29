/** An extra after chapter 1: run the downloaded server and plug it into a real AI app. */
import { useState } from "react";
import { useStore } from "../lib/store";
import { PORT } from "./exportCode";
import { Shell } from "./Shell";
import { clientUnlocked, course, hasWeather, type CourseState } from "./state";
import { TakeHome } from "./TakeHome";
import { Progress, Snippet, StepCard } from "./ui";

const ADDRESS = `http://127.0.0.1:${PORT}/mcp`;

interface App {
  id: string;
  label: string;
  steps: (state: CourseState) => { text: string; snippet?: { label: string; text: string } }[];
  docs: string;
}

/** Three AI apps that can use a server running on the same computer. */
const APPS: App[] = [
  {
    id: "claude-code",
    label: "Claude Code",
    docs: "https://code.claude.com/docs/en/mcp",
    steps: (state) => [
      { text: "Open a terminal and run this once. It tells Claude Code where your server is.", snippet: { label: "In a terminal", text: `claude mcp add --transport http ${state.serverName} ${ADDRESS}` } },
      { text: "Start Claude Code by typing claude. Type /mcp to check that your server is listed as connected." },
    ],
  },
  {
    id: "vscode",
    label: "VS Code",
    docs: "https://code.visualstudio.com/docs/copilot/customization/mcp-servers",
    steps: (state) => [
      { text: "Open any folder in VS Code. In it, make a folder called .vscode with a file called mcp.json, and paste this in.", snippet: { label: ".vscode/mcp.json", text: JSON.stringify({ servers: { [state.serverName]: { type: "http", url: ADDRESS } } }, null, 2) } },
      { text: "Save the file and press Start above the server's name if VS Code shows it. Then open the Copilot chat and switch it to Agent." },
    ],
  },
  {
    id: "cursor",
    label: "Cursor",
    docs: "https://cursor.com/docs/mcp",
    steps: (state) => [
      { text: "Open any folder in Cursor. In it, make a folder called .cursor with a file called mcp.json, and paste this in.", snippet: { label: ".cursor/mcp.json", text: JSON.stringify({ mcpServers: { [state.serverName]: { url: ADDRESS } } }, null, 2) } },
      { text: "Save the file. In Cursor's settings, open the MCP section and check that your server is switched on. Then open the agent chat." },
    ],
  },
];

export function Connect() {
  const state = useStore(course, (s) => s);
  const [step, setStep] = useState(1);
  const [appId, setAppId] = useState(APPS[0]!.id);
  const app = APPS.find((item) => item.id === appId) ?? APPS[0]!;
  const go = (to: number) => {
    setStep(to);
    globalThis.scrollTo?.({ top: 0 });
  };

  if (!clientUnlocked(state)) {
    return (
      <Shell chapter={null} part="host">
        <section className="c-card">
          <div className="c-stack-s">
            <h1 className="c-title">Build your server first</h1>
            <p className="c-lead">You need a server before you can plug it into an AI app. Finish chapter 1, then come back here.</p>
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

  return (
    <Shell chapter={null} part="host">
      <Progress step={step} total={3} label={state.serverName} />
      {step === 1 && (
        <StepCard
          title="Run your server on your computer"
          lead={
            <>
              So far <strong>{state.serverName}</strong> has lived in this browser tab, where only this page can reach it. To let a real AI app use it, run it on your computer.
            </>
          }
          next="Next: pick an AI app"
          onNext={() => go(2)}
          blocker={() => null}
        >
          <TakeHome state={state} kind="server" />
          <ol className="c-how">
            <li>
              <strong>Download</strong> the zip above and unzip it.
            </li>
            <li>
              <strong>Open a terminal</strong> in that folder and follow "Run it" in the README file. It is three or four lines to copy.
            </li>
            <li>
              <strong>Leave it running.</strong> When it is ready, your server is at this address:
            </li>
          </ol>
          <Snippet label="Your server's address" text={ADDRESS} />
          <p className="c-hint">127.0.0.1 means "this computer". Only apps on your own computer can reach it, so nothing is exposed to the internet.</p>
        </StepCard>
      )}
      {step === 2 && (
        <StepCard title="Add it to an AI app" lead="An AI app is a host, like the one you built in chapter 3. You give it your server's address, and its client does the rest. Pick the app you have." next="Next: ask it something" onBack={() => go(1)} onNext={() => go(3)} blocker={() => null}>
          <div className="c-segment" role="group" aria-label="AI app">
            {APPS.map((item) => (
              <button key={item.id} type="button" className={item.id === appId ? "c-segment-btn on" : "c-segment-btn"} aria-pressed={item.id === appId} onClick={() => setAppId(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <ol className="c-how">
            {app.steps(state).map((item, index) => (
              <li key={index}>
                {item.text}
                {item.snippet && <Snippet label={item.snippet.label} text={item.snippet.text} />}
              </li>
            ))}
          </ol>
          <p className="c-hint">
            Menus move between versions. If a step looks different, <a href={app.docs}>{app.label}'s own MCP guide</a> has the current one.
          </p>
          <p className="c-note">
            <strong>What the app just did:</strong> its client sent your server a <code className="c-tag">tools/list</code>, the same message you sent in chapter 2, and handed the list to its model.
          </p>
        </StepCard>
      )}
      {step === 3 && (
        <StepCard title="Ask it something" lead={`In ${app.label}, type a request your tool can help with. Don't mention the tool. The model reads your description and decides, the way you did in chapter 3.`} onBack={() => go(2)} onNext={() => undefined} blocker={() => null}>
          <Snippet label="Try typing this" text={state.ask} />
          {hasWeather(state) && <Snippet label="Or, for your weather tool" text={state.extraTools.find((tool) => tool.kind === "weather")?.ask ?? ""} />}
          <p className="c-hint">The app will ask before it uses your tool for the first time. Say yes, and watch the terminal where your server is running: a request arrives.</p>
          <div className="c-preview">
            <span className="c-code-label c-code-label-inline">If it doesn't work</span>
            <ul className="c-list">
              <li>Check the terminal: the server must still be running.</li>
              <li>Check the address in the app. It ends in /mcp.</li>
              <li>If the app can't connect to the Java download, try the Python one. It also answers apps that still speak an older version of MCP.</li>
              <li>
                To test the server without an AI app, run <code className="c-tag">npx @modelcontextprotocol/inspector</code>, choose Streamable HTTP and paste the address. It is the official MCP testing tool.
              </li>
            </ul>
          </div>
          <div className="c-next">
            <strong>What about chat apps on the web?</strong>
            <span>Apps that run on someone else's computers, such as Claude or ChatGPT in a browser, can't reach 127.0.0.1. They need a public address for your server. A "Go live" button for that is planned.</span>
          </div>
          <div className="c-nav">
            <a className="c-btn c-btn-primary" href="#/">
              Back to the start
            </a>
          </div>
        </StepCard>
      )}
    </Shell>
  );
}
