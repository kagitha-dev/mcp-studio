import type { ReactNode } from "react";
import { useStore } from "../lib/store";
import { clientUnlocked, course, hostUnlocked } from "./state";

const CHAPTERS = [
  { n: 1, name: "Server", href: "#/learn" },
  { n: 2, name: "Client", href: "#/client" },
  { n: 3, name: "Host", href: "#/host" },
];

/** The frame around every course screen: the wordmark and the three chapters. Nothing else. */
export function Shell({ chapter, children }: { chapter: number | null; children: ReactNode }) {
  const clientOpen = useStore(course, clientUnlocked);
  const hostOpen = useStore(course, hostUnlocked);
  return (
    <div className="course">
      <header className="c-header">
        <div className="c-brand">
          <a className="c-wordmark" href="https://kagitha.com">
            kagitha.
          </a>
          <a className="c-product" href="#/">
            MCP Studio
          </a>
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
      <main className="c-main">{children}</main>
    </div>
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
