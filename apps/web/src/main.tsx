import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Chapter1 } from "./course/Chapter1";
import { Chapter2 } from "./course/Chapter2";
import { Chapter3 } from "./course/Chapter3";
import { Connect } from "./course/Connect";
import { ExtraTool } from "./course/ExtraTool";
import { RealData } from "./course/RealData";
import { Welcome } from "./course/Welcome";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Landing } from "./pages/Landing";
import { Studio } from "./pages/Studio";
import "./styles.css";
import "./course/course.css";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  if (hash.startsWith("#/learn")) return <Chapter1 />;
  if (hash.startsWith("#/client")) return <Chapter2 />;
  if (hash.startsWith("#/host")) return <Chapter3 />;
  // Extras: optional, and open once chapter 1 is done.
  if (hash.startsWith("#/tool")) return <ExtraTool />;
  if (hash.startsWith("#/data")) return <RealData />;
  if (hash.startsWith("#/connect")) return <Connect />;
  // The first version of the studio. Not linked from the course; kept until its
  // tester, inspector and palette are folded into the "what's next" area.
  if (hash.startsWith("#/studio")) return <Studio />;
  if (hash.startsWith("#/old")) return <Landing />;
  return <Welcome />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
