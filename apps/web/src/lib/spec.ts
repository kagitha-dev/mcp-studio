const BASE = "https://modelcontextprotocol.io/specification/2026-07-28";

export const SPEC = {
  overview: `${BASE}/basic/index`,
  meta: `${BASE}/basic/index#_meta`,
  errors: `${BASE}/basic/index#error-codes`,
  resultType: `${BASE}/basic/index#resulttype`,
  statelessness: `${BASE}/basic/index#statelessness`,
  versioning: `${BASE}/basic/versioning`,
  discover: `${BASE}/server/discover`,
  tools: `${BASE}/server/tools`,
  toolResult: `${BASE}/server/tools#tool-result`,
  toolErrors: `${BASE}/server/tools#error-handling`,
  structured: `${BASE}/server/tools#structured-content`,
  resources: `${BASE}/server/resources`,
  prompts: `${BASE}/server/prompts`,
  caching: `${BASE}/server/utilities/caching`,
  http: `${BASE}/basic/transports/streamable-http`,
  headers: `${BASE}/basic/transports/streamable-http#standard-request-headers`,
  headerValidation: `${BASE}/basic/transports/streamable-http#server-validation`,
  changelog: `${BASE}/changelog`,
  architecture: "https://modelcontextprotocol.io/docs/learn/architecture",
} as const;
