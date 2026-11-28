import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Landing } from "./pages/Landing";
import { Studio } from "./pages/Studio";
import "./styles.css";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const route = hash.startsWith("#/studio") ? "studio" : "landing";
  if (route === "studio") return <Studio />;
  return <Landing />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
