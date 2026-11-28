/**
 * Content for the first two journey steps: a demo server, a scripted host,
 * and the "be the model" scenarios.
 */
import type { ProjectInput } from "@mcp-studio/core";

export const DEMO_PROJECT: ProjectInput = {
  formatVersion: 1,
  server: {
    name: "demo-weather",
    version: "1.0.0",
    title: "Demo weather",
    instructions: "Weather and time lookups for any city.",
  },
  tools: [
    {
      name: "get_weather",
      title: "Current weather",
      description: "Get the current weather for a city. Use when the user asks about weather, temperature or rain right now.",
      inputs: [{ name: "city", type: "string", description: "City name, e.g. Pune", required: true }],
      action: {
        type: "template",
        text: "{{city}}: 27°C, light breeze, 10% chance of rain.",
        structured: { city: "{{city}}", tempC: 27, conditions: "light breeze" },
      },
    },
    {
      name: "get_local_time",
      title: "Local time",
      description: "Get the current local time in a city. Use when the user asks what time it is somewhere.",
      inputs: [{ name: "city", type: "string", description: "City name", required: true }],
      action: { type: "template", text: "It is 14:05 in {{city}} (demo clock)." },
    },
  ],
};

export interface HostPlan {
  /** What the (scripted) model decided. */
  thought: string;
  call?: { name: string; arguments: Record<string, unknown> };
  /** Reply when no tool is used. */
  reply?: string;
}

/**
 * The scripted host's "model". It is deliberately simple and says so: the
 * point is to watch the protocol, not to fake intelligence.
 */
export function planReply(message: string): HostPlan {
  const text = message.trim();
  const city = /\b(?:in|at|for)\s+([A-Z][\p{L}.' -]*?)(?:[?.!,]|\s+(?:today|now|right now)\b|$)/u.exec(text)?.[1]?.trim();
  if (/\b(weather|temperature|rain|hot|cold|sunny)\b/i.test(text)) {
    if (!city) return { thought: "Needs get_weather, but which city?", reply: "Which city should I check?" };
    return { thought: `The user asks about weather, and get_weather's description says it handles that.`, call: { name: "get_weather", arguments: { city } } };
  }
  if (/\b(time|clock|o'clock)\b/i.test(text)) {
    if (!city) return { thought: "Needs get_local_time, but which city?", reply: "Which city's time do you want?" };
    return { thought: `The user asks for the time, and get_local_time fits.`, call: { name: "get_local_time", arguments: { city } } };
  }
  return {
    thought: "None of the tool descriptions match this, so no tool is called.",
    reply: "I can answer that myself; no tool needed. (Try asking about the weather or the time in a city.)",
  };
}

export const SUGGESTIONS = ["What's the weather in Pune?", "What time is it in Tokyo?", "Tell me a joke"];

export interface ModelScenario {
  user: string;
  tools: { name: string; description: string }[];
  answer: string;
  why: string;
}

/** Step 2: the learner sees only names and descriptions, like a model does. */
export const MODEL_SCENARIOS: ModelScenario[] = [
  {
    user: "Is it going to rain in Mumbai this weekend?",
    tools: [
      { name: "get_weather", description: "Get the current weather for a city. Use when the user asks about weather right now." },
      { name: "get_forecast", description: "Get the weather forecast for a city for the next 7 days. Use when the user asks about upcoming weather." },
      { name: "search_news", description: "Search recent news articles by keyword." },
    ],
    answer: "get_forecast",
    why: "Both weather tools sound right, but only get_forecast's description mentions upcoming days. The description is the only thing the model has to go on.",
  },
  {
    user: "Show me the open bugs in our payments repo.",
    tools: [
      { name: "do_stuff", description: "Handles various things." },
      { name: "list_issues", description: "List issues in a GitHub repository, filtered by state (open or closed) and label. Use when the user asks about bugs, issues or tickets." },
      { name: "create_issue", description: "Create a new issue in a GitHub repository. Use only when the user explicitly asks to file or open an issue." },
    ],
    answer: "list_issues",
    why: "do_stuff might do it, but a model cannot tell from 'Handles various things'. Vague descriptions get ignored, or worse, picked at random.",
  },
  {
    user: "Delete all my old test files.",
    tools: [
      { name: "list_files", description: "List files in a folder. Read-only." },
      { name: "read_file", description: "Read a text file by its path. Read-only." },
      { name: "search_files", description: "Search file contents for some text. Read-only." },
    ],
    answer: "none",
    why: "No tool here can delete anything, and every description says read-only. The right move is no tool call: the model should tell the user it can't.",
  },
];
