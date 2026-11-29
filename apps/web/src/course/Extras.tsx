/**
 * What comes after the three chapters. Each extra is optional and adds to what
 * the learner already built, without changing the chapters themselves.
 */
import { MAX_OWN_TOOLS, allTools, hasWeather, ownTools, update, type CourseState } from "./state";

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
            {tool.kind === "weather" && <span className="c-hint">Fetches real data from the internet.</span>}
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
            Add a tool that fetches real data
          </a>
        )}
      </div>
    </div>
  );
}

const EXTRAS = [
  { href: "#/connect", name: "Use it in a real AI app", about: "Run your server on your computer and plug it into Claude Code, VS Code or Cursor." },
  { href: "#/data", name: "Fetch real data", about: "Give your server a tool that asks a live weather service on the internet." },
  { href: "#/tool", name: "Add another tool", about: "Teach your server a second skill, so the model has to choose between them." },
  { href: "#/servers", name: "Explore real servers", about: "Look inside a file server, a database server and a GitHub server, and try their tools." },
];

/** Links to the extras, as a list of cards. */
export function ExtrasList() {
  return (
    <ul className="c-extras">
      {EXTRAS.map((extra) => (
        <li key={extra.href}>
          <a className="c-extra" href={extra.href}>
            <strong>{extra.name}</strong>
            <span>{extra.about}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
