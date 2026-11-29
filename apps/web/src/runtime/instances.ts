/** The learner's own server. It lives in a Web Worker, started the first time it is needed. */
import { Runtime, workerTransport } from "./runtime";

let learnerRuntime: Runtime | null = null;

export function learner(): Runtime {
  learnerRuntime ??= new Runtime("my-first-server", workerTransport());
  return learnerRuntime;
}
