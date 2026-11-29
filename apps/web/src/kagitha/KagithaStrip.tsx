import "./kagitha.css";
import { CHANNEL, LAB, siteLink } from "./links";

/** The strip at the foot of every kagitha lab: whose lab this is, and where to find the rest. */
export function KagithaStrip() {
  return (
    <footer className="k-strip">
      <p className="k-strip-about">
        <strong>{LAB.name}</strong> is a{" "}
        <a className="k-link" href={siteLink("/", "strip-wordmark")}>
          kagitha.
        </a>{" "}
        lab. Free videos, articles and labs on AI, Java and system design.
      </p>
      <nav aria-label="More from kagitha">
        <ul className="k-strip-links">
          <li>
            <a className="k-link" href={siteLink("/lab", "strip-labs")}>
              More labs
            </a>
          </li>
          <li>
            <a className="k-link" href={siteLink("/videos", "strip-videos")}>
              Videos
            </a>
          </li>
          <li>
            <a className="k-link" href={CHANNEL} target="_blank" rel="noopener">
              YouTube
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
          <li>
            <a className="k-link" href={siteLink("/", "strip-newsletter", "#subscribe")}>
              Newsletter
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
