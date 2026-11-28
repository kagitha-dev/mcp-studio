/**
 * The two servers the studio runs: the learner's own project, and a small
 * demo server used in the first two journey steps. Each lives in its own worker.
 */
import { Runtime, workerTransport } from "./runtime";

let learnerRuntime: Runtime | null = null;
let demoRuntime: Runtime | null = null;

export function learner(): Runtime {
  learnerRuntime ??= new Runtime("my-first-server", workerTransport());
  return learnerRuntime;
}

export function demo(): Runtime {
  demoRuntime ??= new Runtime("demo-weather", workerTransport());
  return demoRuntime;
}
