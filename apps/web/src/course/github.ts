/**
 * Helpers for the GitHub tool in chapter 1: a preview of what it would reply,
 * plain words for what can go wrong, and an answer saved earlier for when
 * GitHub can't be reached.
 */
import { renderString, shapeValue } from "@mcp-studio/core";
import { GITHUB, GITHUB_START, REPO_FIELDS, buildProject, freshCourse, githubAction, repoLine, type RepoField } from "./state";

export type Repo = Record<string, unknown>;

/** Why GitHub gave no list: no such user, too many questions this hour, or no connection. */
export type Trouble = "missing" | "limit" | "offline";

/** The reply the tool writes for a list of projects: the same templates the server itself uses. */
export function writeReply(repos: Repo[], fields: RepoField[], username: string): string {
  if (repos.length === 0) return renderString(GITHUB.empty, { username });
  const shape = githubAction(fields).shape;
  const shaped = shapeValue(repos, shape) as Repo[];
  const lines = shaped.map((item) => renderString(repoLine(fields), { item }));
  return `${renderString(GITHUB.heading, { username })}\n${lines.join("\n")}`;
}

/** The project names in a reply the tool wrote. */
export function namesIn(reply: string): string[] {
  return reply
    .split("\n")
    .slice(1)
    .map((line) => line.split(" | ")[0]?.trim() ?? "")
    .filter(Boolean);
}

/** "a, b and c" */
export function listed(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** What a server's error text means, when the tool could not get a list from GitHub. */
export function troubleIn(text: string): Trouble {
  if (/\b404\b/.test(text)) return "missing";
  if (/\b(403|429)\b|rate limit/i.test(text)) return "limit";
  return "offline";
}

export function troubleWords(trouble: Trouble, username: string): string {
  if (trouble === "missing") return `GitHub has no user called "${username}". Check the spelling.`;
  if (trouble === "limit") return "GitHub answers about 60 questions an hour from one internet connection without signing in, and this connection has used them up. Try again in a while.";
  return "GitHub couldn't be reached. Check your internet connection and try again.";
}

const asked = new Map<string, Promise<{ repos: Repo[] } | { trouble: Trouble }>>();

/**
 * Asks GitHub for a user's projects, for the preview while the learner sets
 * the tool up. Each user is asked once per visit, so stepping back and forth
 * does not use up the hourly allowance.
 */
export function askGithub(username: string, doFetch: typeof fetch = fetch): Promise<{ repos: Repo[] } | { trouble: Trouble }> {
  const key = username.trim().toLowerCase();
  const known = asked.get(key);
  if (known) return known;
  const answer = (async () => {
    try {
      const reply = await doFetch(renderString(GITHUB.url, { username: key }), { headers: { Accept: "application/vnd.github+json" } });
      if (!reply.ok) return { trouble: troubleIn(String(reply.status)) };
      const repos = (await reply.json()) as unknown;
      return Array.isArray(repos) ? { repos: repos as Repo[] } : { trouble: "offline" as const };
    } catch {
      return { trouble: "offline" as const };
    }
  })();
  asked.set(key, answer);
  // A failed question may work next time, so only good answers are kept.
  void answer.then((result) => "trouble" in result && asked.delete(key));
  return answer;
}

/** The user the course asks about unless the learner types another. */
export const DEMO_USER = GITHUB_START.inputs[0]!.example;

/** When the saved answer below was copied from GitHub. */
export const SAVED_ON = "30 November 2026";

/** kagitha-dev's public projects, for when GitHub can't be reached. Shown with a note that says so. */
export const SAVED_REPOS: Repo[] = [
  { name: "mcp-studio", language: "TypeScript", stargazers_count: 1, description: null, html_url: "https://github.com/kagitha-dev/mcp-studio" },
  { name: "tiny-llm-lab", language: "HTML", stargazers_count: 0, description: null, html_url: "https://github.com/kagitha-dev/tiny-llm-lab" },
  { name: "zero-to-ai-agent", language: "HTML", stargazers_count: 0, description: "Zero to AI Agent: build AI agents in Java from scratch. LLMs, Ollama, tool calling, MCP (Java SDK), RAG and LangChain4j. Slides + hands-on labs.", html_url: "https://github.com/kagitha-dev/zero-to-ai-agent" },
  { name: "ep3-talking-to-llm", language: "Java", stargazers_count: 0, description: null, html_url: "https://github.com/kagitha-dev/ep3-talking-to-llm" },
  { name: "markdown", language: "TypeScript", stargazers_count: 0, description: null, html_url: "https://github.com/kagitha-dev/markdown" },
  { name: "mcp-studio-v1", language: "Java", stargazers_count: 0, description: null, html_url: "https://github.com/kagitha-dev/mcp-studio-v1" },
];

/** The demo server in the opener: the same server the learner is about to build. */
export function demoProject() {
  const built = buildProject({ ...freshCourse(), serverName: "demo-server" });
  if (!built.ok) throw new Error("The demo server is not valid.");
  return built.project;
}

export const ALL_FIELDS: RepoField[] = REPO_FIELDS.map((field) => field.id);
