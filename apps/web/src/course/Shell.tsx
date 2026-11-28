import type { ReactNode } from "react";

const CHAPTERS = [
  { n: 1, name: "Server" },
  { n: 2, name: "Client" },
  { n: 3, name: "Host" },
];

/** The frame around every course screen: the wordmark and the three chapters. Nothing else. */
export function Shell({ chapter, children }: { chapter: number | null; children: ReactNode }) {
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
            const locked = item.n > 1;
            return (
              <li key={item.n} className={current ? "c-chapter current" : "c-chapter"} aria-current={current ? "step" : undefined}>
                <span className="c-chapter-n" aria-hidden="true">
                  {item.n}
                </span>
                {item.name}
                {locked && <span className="sr-only"> (coming soon)</span>}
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

export function Arrow() {
  return (
    <svg className="c-arrow" width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true">
      <path d="M2 12h44" stroke="#1B1D3A" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
      <path d="M48 3l10 9-10 9" stroke="#1B1D3A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
