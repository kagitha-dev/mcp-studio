import { useRef, type ReactNode } from "react";
import { KagithaStrip } from "../kagitha/KagithaStrip";
import { siteLink } from "../kagitha/links";
import { useStore } from "../lib/store";
import { Blueprint } from "./BuildPicture";
import type { Part } from "./blueprint";
import { CLIENT_DONE_STEP, DONE_STEP, HOST_DONE_STEP, allTools, clientUnlocked, course, hostUnlocked, outsideServices, type CourseState } from "./state";

export type { Part };
const PART_OF_CHAPTER: Record<number, Part> = { 1: "server", 2: "client", 3: "host" };

const CHAPTERS = [
  { n: 1, name: "Server", href: "#/learn" },
  { n: 2, name: "Client", href: "#/client" },
  { n: 3, name: "Host", href: "#/host" },
];

/** The frame around every course screen: the wordmark, the big picture and the three chapters above, the kagitha strip below. */
export function Shell({ chapter, part, children }: { chapter: number | null; part?: Part; children: ReactNode }) {
  const clientOpen = useStore(course, clientUnlocked);
  const hostOpen = useStore(course, hostUnlocked);
  // The piece this screen is about. Screens about no piece, like the welcome page, show no picture.
  const building = part ?? (chapter ? PART_OF_CHAPTER[chapter] : undefined);
  return (
    <div className="course">
      <header className="c-header">
        <div className="c-brand">
          <a className="c-wordmark" href={siteLink("/", "header-wordmark")}>
            kagitha.
          </a>
          <a className="c-product" href="#/">
            MCP Studio
          </a>
          <BigPicture part={building} />
        </div>
        <ol className="c-chapters" aria-label="Chapters">
          {CHAPTERS.map((item) => {
            const current = item.n === chapter;
            const open = item.n === 1 || (item.n === 2 && clientOpen) || (item.n === 3 && hostOpen);
            const inner = (
              <>
                <span className="c-chapter-n" aria-hidden="true">
                  {item.n}
                </span>
                {item.name}
              </>
            );
            return (
              <li key={item.n}>
                {open && item.href ? (
                  <a className={current ? "c-chapter current" : "c-chapter"} href={item.href} aria-current={current ? "step" : undefined}>
                    {inner}
                  </a>
                ) : (
                  <span className={current ? "c-chapter current" : "c-chapter locked"}>
                    {inner}
                    <span className="sr-only"> (finish the chapter before it first)</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </header>
      {building ? (
        <div className="c-stage">
          <main className="c-main">{children}</main>
          <Blueprint part={building} />
        </div>
      ) : (
        <main className="c-main">{children}</main>
      )}
      <KagithaStrip />
    </div>
  );
}

type Status = "now" | "done" | "later";

/** A button that is always in the header. It opens a map of how MCP fits together and marks the piece being built. */
function BigPicture({ part }: { part?: Part }) {
  const state = useStore(course, (s) => s);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  const serverDone = state.step >= DONE_STEP;
  const clientDone = serverDone && state.clientStep >= CLIENT_DONE_STEP;
  const hostDone = clientDone && state.hostStep >= HOST_DONE_STEP;
  const status = (piece: Part, done: boolean): Status => (part === piece ? "now" : done ? "done" : "later");
  const pieces: { id: Part; word: string; about: string; when: string; href: string; open: boolean; status: Status; name?: string }[] = [
    { id: "server", word: "Server", about: "Offers tools and does the work when asked.", when: "Chapter 1", href: "#/learn", open: true, status: status("server", serverDone), name: state.serverName },
    { id: "client", word: "Client", about: "Carries messages between the AI app and a server.", when: "Chapter 2", href: "#/client", open: clientUnlocked(state), status: status("client", clientDone), name: state.clientName },
    { id: "host", word: "Host", about: "The AI app a person uses. It holds the model, which decides, and the client.", when: "Chapter 3", href: "#/host", open: hostUnlocked(state), status: status("host", hostDone), name: state.hostName },
    { id: "service", word: "Outside service", about: "Where a tool can go to fetch real data, such as GitHub projects or today's weather.", when: "Chapter 1", href: "#/learn", open: true, status: status("service", serverDone && outsideServices(state).length > 0) },
  ];
  const of = (id: Part) => pieces.find((piece) => piece.id === id)!;
  const current = part ? of(part) : undefined;
  // A piece shows the learner's own name for it once they have started on it.
  const label = (id: Part) => (of(id).status !== "later" && of(id).name ? of(id).name! : of(id).word);

  return (
    <>
      <button type="button" className="c-mapbtn" onClick={() => dialog.current?.showModal()}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <rect x="1" y="6" width="5" height="6" rx="1.5" fill="currentColor" />
          <rect x="12" y="6" width="5" height="6" rx="1.5" fill="currentColor" />
          <path d="M6 9h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 3" />
        </svg>
        The big picture
      </button>
      <dialog ref={dialog} className="c-map" aria-labelledby="map-title" onClick={(event) => event.target === dialog.current && close()}>
        <div className="c-map-body">
          <div className="c-stack-s">
            <h2 id="map-title" className="c-title">
              The big picture
            </h2>
            <p className="c-lead">A person asks an AI app for something. The app passes the job along to a helper, and the answer comes back the same way. That is all of MCP.</p>
            <p className="c-map-here">
              {current ? (
                <>
                  Right now you are building: <strong>{current.id === "service" ? "a tool that asks an outside service" : `the ${current.word.toLowerCase()}`}</strong>
                </>
              ) : (
                <>You build these pieces one at a time, in three chapters.</>
              )}
            </p>
          </div>

          <div className="c-map-row" role="img" aria-label="A person types into the host. Inside the host, the model decides and the client carries the message to the server. The server can ask an outside service.">
            <MapNode icon={<Person size={48} />} title="A person" note="Types a request" />
            <MapArrow />
            <div className={`c-map-host ${of("host").status}`}>
              <Badge piece={of("host")} />
              <span className="c-hostbox-label">{of("host").status === "later" ? "The AI app (the host)" : `${state.hostName} (the host)`}</span>
              <div className="c-map-inside">
                <MapNode icon={<Model size={44} />} title="Model" note="Decides" />
                <MapNode icon={<Messenger size={44} />} title={label("client")} note="Carries" piece={of("client")} />
              </div>
            </div>
            <MapArrow />
            <MapNode icon={<Toolbox size={48} />} title={label("server")} note={serverLine(state, of("server").status)} piece={of("server")} />
            <MapArrow />
            <MapNode icon={<Cloud size={48} />} title="Outside service" note="Has real data" piece={of("service")} />
          </div>

          <ul className="c-map-list">
            {pieces.map((piece) => (
              <li key={piece.id} className={piece.status === "now" ? "now" : undefined}>
                <div className="c-stack-xs">
                  <strong>{piece.word}</strong>
                  <span>{piece.about}</span>
                </div>
                {piece.open ? (
                  <a href={piece.href} onClick={close}>
                    {piece.status === "now" ? "You are here" : piece.status === "done" ? `Built · ${piece.when}` : piece.when}
                  </a>
                ) : (
                  <em>{piece.when}</em>
                )}
              </li>
            ))}
          </ul>

          <div className="c-nav">
            <button type="button" className="c-btn c-btn-primary" onClick={close} autoFocus>
              Back to building
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function serverLine(state: CourseState, status: Status): string {
  if (status === "later") return "Does the job";
  const tools = allTools(state);
  return tools.length === 1 ? `Tool: ${tools[0]!.name}` : `${tools.length} tools`;
}

function Badge({ piece }: { piece: { status: Status; when: string } }) {
  return <span className={`c-map-badge ${piece.status}`}>{piece.status === "now" ? "Building now" : piece.status === "done" ? "Built" : piece.when}</span>;
}

function MapNode({ icon, title, note, piece }: { icon: ReactNode; title: string; note: string; piece?: { status: Status; when: string } }) {
  return (
    <div className={piece ? `c-map-node ${piece.status}` : "c-map-node"}>
      {piece && <Badge piece={piece} />}
      {icon}
      <strong>{title}</strong>
      <span>{note}</span>
    </div>
  );
}

function MapArrow() {
  return (
    <svg className="c-map-arrow" width="28" height="20" viewBox="0 0 28 20" fill="none" aria-hidden="true">
      <path d="M2 6h20M18 2l5 4-5 4" stroke="#1B1D3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 14H6M10 10l-5 4 5 4" stroke="#8A90C4" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AppBubble({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <path d="M8 14a10 10 0 0 1 10-10h36a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10H32L18 58V46a10 10 0 0 1-10-10V14Z" fill="#3B3FD8" />
      <circle cx="26" cy="25" r="4" fill="#fff" />
      <circle cx="46" cy="25" r="4" fill="#fff" />
    </svg>
  );
}

export function Toolbox({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <rect x="6" y="20" width="60" height="38" rx="10" fill="#FFC940" />
      <path d="M26 20v-6a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v6" stroke="#1B1D3A" strokeWidth="4" strokeLinecap="round" />
      <rect x="29" y="33" width="14" height="10" rx="3" fill="#1B1D3A" />
    </svg>
  );
}

export function Messenger({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <rect x="6" y="12" width="60" height="42" rx="10" fill="#FF7A59" />
      <path d="M12 20l24 17 24-17" stroke="#1B1D3A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Person({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <circle cx="36" cy="20" r="13" fill="#1B1D3A" />
      <path d="M12 60c0-13 11-22 24-22s24 9 24 22" fill="#1B1D3A" />
    </svg>
  );
}

export function Model({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <rect x="10" y="6" width="52" height="52" rx="16" fill="#12948E" />
      <path d="M36 16l4.5 11.5L52 32l-11.5 4.5L36 48l-4.5-11.5L20 32l11.5-4.5L36 16Z" fill="#fff" />
    </svg>
  );
}

export function Cloud({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 64) / 72} viewBox="0 0 72 64" fill="none" aria-hidden="true">
      <path d="M20 52a14 14 0 0 1-2-27.9A18 18 0 0 1 52.6 20 16 16 0 0 1 52 52H20Z" fill="#8FD3F4" />
      <circle cx="29" cy="37" r="3" fill="#1B1D3A" />
      <circle cx="43" cy="37" r="3" fill="#1B1D3A" />
    </svg>
  );
}

export function Arrow() {
  return (
    <svg className="c-arrow" width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true">
      <path d="M2 12h44" stroke="#1B1D3A" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
      <path d="M48 3l10 9-10 9" stroke="#1B1D3A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
