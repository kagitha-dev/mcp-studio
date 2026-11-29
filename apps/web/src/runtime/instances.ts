/** The servers the course runs. Each lives in its own Web Worker, started the first time it is needed. */
import { Runtime, workerTransport } from "./runtime";

let learnerRuntime: Runtime | null = null;
let galleryRuntime: Runtime | null = null;

/** The learner's own server. */
export function learner(): Runtime {
  learnerRuntime ??= new Runtime("my-first-server", workerTransport());
  return learnerRuntime;
}

/** The ready-made server being explored in "Real servers". Kept apart, so the learner's own server is untouched. */
export function gallery(): Runtime {
  galleryRuntime ??= new Runtime("real-server", workerTransport());
  return galleryRuntime;
}
