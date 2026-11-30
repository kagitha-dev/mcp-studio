/**
 * What comes after the three chapters. Each extra is optional and adds to what
 * the learner already built, without changing the chapters themselves.
 */
import { MAX_OWN_TOOLS, allTools, clientUnlocked, hasWeather, ownTools, update, type CourseState } from "./state";

/** The tools on the learner's server, with the ways to add more. Shown once chapter 1 is done. */
export function YourTools({ state }: { state: CourseState }) {
  const tools = allTools(state);
  const remove = (name: string) => update({ extraTools: state.extraTools.filter((tool) => tool.name !== name), ...(state.extraTools.find((tool) => tool.name === name)?.kind === "weather" ? { weatherRan: false, dataStep: 1 } : {}) });
  return (
    <div className="c-tools">
      <div className="c-stack-xs">
        <h2 className="c-subtitle">{tools.length === 1 ? "Your server has one tool" : `Your server has ${tools.length} tools`}</h2>
        <p className="c-hint">Real servers usually have several. With more than one, the model has a real choice to make in chapter 3.</p>
      </div>
      <ul className="c-toollist">
        {tools.map((tool, index) => (
          <li key={tool.name} className="c-toolcard">
            <strong className="c-toolcard-name">{tool.name}</strong>
            <span>{tool.description}</span>
            {tool.kind && <span className="c-hint">Fetches real data from the internet.</span>}
            {index > 0 && (
              <div className="c-nav">
                {!tool.kind && (
                  <a className="c-btn c-btn-quiet c-btn-small" href={`#/tool/${index}`}>
                    Change
                  </a>
                )}
                <button type="button" className="c-btn c-btn-quiet c-btn-small" onClick={() => remove(tool.name)} aria-label={`Remove the tool ${tool.name}`}>
                  Remove
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="c-nav">
        {ownTools(state).length < MAX_OWN_TOOLS && (
          <a className="c-btn c-btn-dashed" href="#/tool">
            Add another tool
          </a>
        )}
        {!hasWeather(state) && (
          <a className="c-btn c-btn-dashed" href="#/data">
            {state.source === "github" ? "Add a weather tool" : "Add a tool that fetches real data"}
          </a>
        )}
      </div>
    </div>
  );
}

/** `needsServer` extras build on the learner's own server, so they open once chapter 1 is done. */
const EXTRAS = [
  { href: "#/servers", name: "Explore real servers", about: "Look inside a file server, a database server and a GitHub server, and try their tools.", needsServer: false },
  { href: "#/connect", name: "Use it in a real AI app", about: "Run your server on your computer and plug it into Claude Code, VS Code or Cursor.", needsServer: true },
  { href: "#/data", name: "Fetch real data", about: "Give your server a second tool that fetches real data: one that asks a live weather service.", needsServer: true },
  { href: "#/tool", name: "Add another tool", about: "Teach your server a second skill, so the model has to choose between them.", needsServer: true },
];

/** Links to the extras, as a list of cards. Shown on the first screen too, so a visitor sees everything the studio holds. */
export function ExtrasList({ state }: { state: CourseState }) {
  const hasServer = clientUnlocked(state);
  return (
    <ul className="c-extras">
      {EXTRAS.map((extra) => {
        const open = hasServer || !extra.needsServer;
        return (
          <li key={extra.href}>
            <a className={open ? "c-extra" : "c-extra later"} href={extra.href}>
              <strong>{extra.name}</strong>
              <span>{extra.about}</span>
              <em>{open ? "Open now" : "After chapter 1"}</em>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
