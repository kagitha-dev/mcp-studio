/**
 * Where a kagitha lab points back to: the main site, the channel and the videos
 * that go with the lab. This folder has no ties to the rest of the app, so
 * another lab can copy it and change only `LAB` and `VIDEOS`.
 */

/** Which lab this is. `utm` is what kagitha.com's analytics sees as the source. */
export const LAB = { name: "MCP Studio", utm: "mcp-studio" };

const SITE = "https://kagitha.com";

/** A link to kagitha.com that says which lab, and which spot in it, sent the visitor. */
export function siteLink(path: string, where: string, hash = ""): string {
  const query = new URLSearchParams({ utm_source: LAB.utm, utm_medium: "lab", utm_content: where });
  return `${SITE}${path}?${query}${hash}`;
}

export const CHANNEL = "https://www.youtube.com/@kagitha-dev";

export type Video = { id: string; title: string; about: string };

/** The videos that teach the same thing as this lab, in the order to watch them. */
export const VIDEOS: Video[] = [
  { id: "SUyQJTChJdA", title: "MCP Explained", about: "The idea behind MCP, in plain words. Good to watch before you build." },
  { id: "hid10j7AgkM", title: "MCP Hello World in Java", about: "Build a first MCP server and client in real Java code, step by step." },
];

export const watchLink = (video: Video) => `https://www.youtube.com/watch?v=${video.id}`;
export const thumbnail = (video: Video) => `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
