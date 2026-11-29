import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { Chapter1 } from "./course/Chapter1";
import { Chapter2 } from "./course/Chapter2";
import { Chapter3 } from "./course/Chapter3";
import { Connect } from "./course/Connect";
import { ExtraTool } from "./course/ExtraTool";
import { Gallery } from "./course/Gallery";
import { RealData } from "./course/RealData";
import { Welcome } from "./course/Welcome";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles.css";
import "./course/course.css";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function useHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

// The app routes on the URL hash, which Vercel Analytics ignores by default.
// Report each hash route as its own page so chapters show up separately.
function PageAnalytics() {
  const hash = useHash();
  const path = hash.startsWith("#/") ? hash.slice(1) : "/";
  const route = path.match(/^\/[^/?#]*/)?.[0] ?? "/";
  return <Analytics route={route} path={path} />;
}

function App() {
  const hash = useHash();
  if (hash.startsWith("#/learn")) return <Chapter1 />;
  if (hash.startsWith("#/client")) return <Chapter2 />;
  if (hash.startsWith("#/host")) return <Chapter3 />;
  // Extras: optional, and open once chapter 1 is done.
  if (hash.startsWith("#/tool")) return <ExtraTool />;
  if (hash.startsWith("#/data")) return <RealData />;
  if (hash.startsWith("#/connect")) return <Connect />;
  if (hash.startsWith("#/servers")) return <Gallery />;
  return <Welcome />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <PageAnalytics />
  </StrictMode>,
);
