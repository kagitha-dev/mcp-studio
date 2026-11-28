import { useState } from "react";
import { downloadZip, exportFiles, LANGUAGES, mainFile, type Kind, type Language } from "./exportCode";
import type { CourseState } from "./state";

const WORDS: Record<Kind, { title: string; intro: string; look: string }> = {
  server: {
    title: "Take your server with you",
    intro: "The same server as real code you can run on your computer. Pick a language.",
    look: "Look for your server name, your tool, its inputs and its reply. They are all in here.",
  },
  client: {
    title: "Take your client with you",
    intro: "The same client as real code. It sends the three messages you just sent, to your server running on your computer. Pick a language.",
    look: "Look for your client name and the three messages: discover, list tools, call a tool.",
  },
};

/** Download what the learner built as a small project on an official MCP SDK. */
export function TakeHome({ state, kind }: { state: CourseState; kind: Kind }) {
  const [language, setLanguage] = useState<Language>("python");
  const [failed, setFailed] = useState(false);
  const choice = LANGUAGES.find((item) => item.id === language)!;
  const files = exportFiles(state, language, kind);
  const path = mainFile(language, kind);
  const main = files.find((file) => file.path === path);
  const words = WORDS[kind];
  const download = () => {
    setFailed(false);
    downloadZip(state, language, kind).catch(() => setFailed(true));
  };
  return (
    <div className="c-takehome">
      <div className="c-stack-xs">
        <h2 className="c-subtitle">{words.title}</h2>
        <p className="c-hint">{words.intro}</p>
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
        <p className="c-hint">{words.look}</p>
        <span className="c-code-label">{path}</span>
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
