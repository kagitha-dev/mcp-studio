import type { ReactNode } from "react";
import { useStore } from "../lib/store";
import { MESSAGES, blueprint, type Blueprint as Picture, type Part } from "./blueprint";
import { Cloud, Messenger, Model, Person, Toolbox, AppBubble } from "./Shell";
import { course } from "./state";

/** What the learner has built so far, drawn beside the step. It gains a piece each time they finish one. */
export function Blueprint({ part }: { part?: Part }) {
  const state = useStore(course, (s) => s);
  const picture = blueprint(state, part);
  const { server, client, host, person, service, serviceName } = picture;
  const now = (piece: Part) => (part === piece ? " now" : "");

  const clientPiece = client ? (
    <Piece className={`c-bp-piece${now("client")}`} icon={<Messenger size={34} />} kind="Client" name={client.name} />
  ) : (
    <Ghost icon={<Messenger size={26} />} kind="Client" when="Chapter 2" />
  );

  return (
    <aside className="c-bp" aria-labelledby="bp-title">
      <div className="c-bp-head">
        <h2 id="bp-title">What you're building</h2>
        <span>It grows with every step</span>
      </div>

      <div className="c-bp-canvas" role="img" aria-label={describe(picture)}>
        {person && (
          <>
            <div className="c-bp-piece c-bp-in">
              <div className="c-bp-row">
                <Person size={34} />
                <div className="c-bp-names">
                  <span className="c-bp-kind">A person</span>
                  <span className="c-bp-say">"{person.ask}"</span>
                </div>
              </div>
              {person.answer && <span className="c-bp-say c-bp-answer c-bp-in">"{person.answer}"</span>}
            </div>
            <Wire />
          </>
        )}

        {host ? (
          <div className={`c-bp-host c-bp-in${now("host")}`}>
            <div className="c-bp-row">
              <AppBubble size={34} />
              <div className="c-bp-names">
                <span className="c-bp-kind">Host (the AI app)</span>
                <strong>{host.name}</strong>
              </div>
            </div>
            <div className="c-bp-inside">
              <Piece className="c-bp-piece" icon={<Model size={30} />} kind="Model" name={host.connected ? `Knows ${count(server.tools.length, "tool")}` : "Decides"} />
              {clientPiece}
            </div>
          </div>
        ) : (
          <>
            <Ghost icon={<AppBubble size={26} />} kind="Host" when="Chapter 3" />
            {clientPiece}
          </>
        )}

        <Wire>
          {client &&
            (client.sent.length > 0 ? (
              client.sent.map((kind) => (
                <span key={kind} className={kind === "error" ? "c-bp-msg error c-bp-in" : "c-bp-msg c-bp-in"}>
                  {kind === "error" ? "an error came back" : kind}
                </span>
              ))
            ) : (
              <span className="c-bp-msg quiet">no messages yet</span>
            ))}
        </Wire>

        <div className={`c-bp-server c-bp-in${now("server")}`}>
          <div className="c-bp-row">
            <Toolbox size={38} />
            <div className="c-bp-names">
              <span className="c-bp-kind">Server</span>
              <strong>{server.name}</strong>
            </div>
            {server.working && <span className="c-bp-live c-bp-in">Working</span>}
          </div>
          {server.tools.length === 0 && <span className="c-bp-empty">No tools yet</span>}
          {server.tools.map((tool, index) => (
            <div key={index} className="c-bp-tool c-bp-in">
              <span className="c-bp-kind">Tool</span>
              <strong>{tool.name}</strong>
              {tool.inputs && (
                <span className="c-bp-line c-bp-in">
                  <em>Needs</em> {tool.inputs.length > 0 ? tool.inputs.join(", ") : "nothing"}
                </span>
              )}
              {tool.reply && (
                <span className="c-bp-line c-bp-in">
                  <em>Replies</em> "{tool.reply}"
                </span>
              )}
              {tool.real && (
                <span className="c-bp-line">
                  <em>Replies</em> with real data
                </span>
              )}
            </div>
          ))}
        </div>

        {(service || part === "service") && (
          <>
            <Wire />
            {service ? <Piece className={`c-bp-piece${now("service")}`} icon={<Cloud size={34} />} kind="Outside service" name={serviceName} /> : <Ghost icon={<Cloud size={26} />} kind="Outside service" when="Not added yet" />}
          </>
        )}
      </div>

      <p className="c-bp-news" aria-live="polite">
        {picture.news}
      </p>
    </aside>
  );
}

function Piece({ className, icon, kind, name }: { className: string; icon: ReactNode; kind: string; name: string }) {
  return (
    <div className={`${className} c-bp-in`}>
      <div className="c-bp-row">
        {icon}
        <div className="c-bp-names">
          <span className="c-bp-kind">{kind}</span>
          <strong>{name}</strong>
        </div>
      </div>
    </div>
  );
}

/** A piece that is not built yet: an outline, and the chapter that builds it. */
function Ghost({ icon, kind, when }: { icon: ReactNode; kind: string; when: string }) {
  return (
    <div className="c-bp-ghost">
      {icon}
      <span>{kind}</span>
      <em>{when}</em>
    </div>
  );
}

/** The line two pieces talk over, with the messages that have crossed it. */
function Wire({ children }: { children?: ReactNode }) {
  return (
    <div className="c-bp-wire">
      <span className="c-bp-wire-line" />
      {children && <div className="c-bp-msgs">{children}</div>}
    </div>
  );
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function describe(picture: Picture): string {
  const { server, client, host, person, service } = picture;
  const parts = [`Your server ${server.name} has ${count(server.tools.length, "tool")}${server.tools.length > 0 ? `: ${server.tools.map((tool) => tool.name).join(", ")}` : ""}.`];
  if (client) parts.push(`Your client ${client.name} has sent ${client.sent.length} of ${MESSAGES.length} kinds of message.`);
  else parts.push("The client comes in chapter 2.");
  if (host) parts.push(`Your AI app ${host.name} holds a model and your client${host.connected ? ", and is connected to your server" : ""}.`);
  else parts.push("The host comes in chapter 3.");
  if (person) parts.push("A person types a request into the AI app.");
  if (service) parts.push("One tool asks an outside service for real data.");
  return parts.join(" ");
}
