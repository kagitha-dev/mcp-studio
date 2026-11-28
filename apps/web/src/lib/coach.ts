import type { Exchange } from "../runtime/runtime";
import { errorOf, resultOf } from "../runtime/runtime";
import type { CoachNote } from "../state/studio";
import { explain } from "./notes";
import { SPEC } from "./spec";

/** A coach note for any exchange the learner triggered directly. */
export function coachForExchange(exchange: Exchange, did: string): CoachNote {
  const note = explain(exchange);
  const error = errorOf(exchange);
  const result = resultOf(exchange);
  if (error) {
    return { did, wire: `the server answered HTTP ${exchange.response.status} with ${note.response}.`, why: note.detail, spec: note.spec };
  }
  if (result?.isError) {
    return {
      did,
      wire: "a normal result came back, marked isError: true, with your error message as text.",
      why: "Tool errors go back to the model as content so it can read them and try again. Protocol errors are for broken requests, not for 'the city was blank'.",
      spec: SPEC.toolErrors,
    };
  }
  switch (exchange.method) {
    case "tools/call":
      return {
        did,
        wire: `tools/call went out with your arguments and came back with ${note.response}.`,
        why: "The text content is exactly what the model reads. structuredContent is for programs: it must match the outputSchema.",
        spec: SPEC.toolResult,
      };
    case "tools/list":
      return { did, wire: `tools/list returned ${note.response}.`, why: "This list is the model's whole view of your server.", spec: SPEC.tools };
    default:
      return { did, wire: `${exchange.method}: ${note.response}.`, why: note.detail, spec: note.spec };
  }
}
