/**
 * File adapters for the File server blueprint: a virtual folder of sample
 * files, or a real folder the learner grants with the File System Access API.
 * The interpreter has already rejected absolute paths and "..".
 */
import { ToolError, type FileAdapter, type FileEntry } from "@mcp-studio/core";

export const SAMPLE_FILES: Record<string, string> = {
  "README.md": `# Team handbook (sample)

This folder is a sample for MCP Studio's file server blueprint.

- notes/ holds meeting notes
- data/ holds small CSV files
- src/ holds a tiny script

Ask the model what is in here, or search for "pricing".
`,
  "notes/2026-11-18-planning.md": `# Planning, 18 Nov

- Ship the pricing page before the December release.
- Asha owns the onboarding emails.
- Revisit the free tier limits in January.
`,
  "notes/2026-11-25-retro.md": `# Retro, 25 Nov

Went well: faster reviews, fewer flaky tests.
Needs work: pricing copy still unclear; release notes were late.
`,
  "data/cities.csv": `city,country,population_millions
Pune,India,7.4
Lisbon,Portugal,0.5
Seoul,South Korea,9.4
Lagos,Nigeria,15.9
`,
  "src/hello.py": `def greet(name: str) -> str:
    return f"Hello, {name}!"


if __name__ == "__main__":
    print(greet("world"))
`,
};

const MAX_FILE_BYTES = 200_000;
const MAX_MATCHES = 50;
const TEXT_FILE = /\.(md|markdown|txt|csv|json|ya?ml|toml|py|js|ts|tsx|jsx|java|go|rs|rb|html|css|sql|sh|ini|cfg|log|xml)$/i;

function searchText(path: string, text: string, query: string, out: { path: string; line: number; text: string }[]) {
  const needle = query.toLowerCase();
  text.split("\n").forEach((line, i) => {
    if (out.length < MAX_MATCHES && line.toLowerCase().includes(needle)) out.push({ path, line: i + 1, text: line.trim() });
  });
}

export function virtualFolder(files: Record<string, string> = SAMPLE_FILES): FileAdapter {
  const under = (dir: string) => (dir ? `${dir}/` : "");
  return {
    async read(path) {
      const text = files[path];
      if (text === undefined) {
        if (Object.keys(files).some((f) => f.startsWith(under(path)))) throw new ToolError(`${path} is a folder. Use list_files to see what is inside.`);
        throw new ToolError(`No file at ${path || "(root)"}.`);
      }
      return text;
    },
    async list(path) {
      const prefix = under(path);
      const entries = new Map<string, FileEntry>();
      for (const [file, text] of Object.entries(files)) {
        if (!file.startsWith(prefix)) continue;
        const [head, ...rest] = file.slice(prefix.length).split("/");
        if (!head) continue;
        entries.set(head, rest.length ? { name: head, type: "directory" } : { name: head, type: "file", size: text.length });
      }
      if (entries.size === 0 && path) throw new ToolError(`No folder at ${path}.`);
      return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name));
    },
    async search(path, query) {
      const out: { path: string; line: number; text: string }[] = [];
      for (const [file, text] of Object.entries(files)) if (file.startsWith(under(path))) searchText(file, text, query, out);
      return out;
    },
  };
}

/** A real folder the learner granted. Read-only: the studio never writes to it. */
export function grantedFolder(root: FileSystemDirectoryHandle): FileAdapter {
  async function dirAt(path: string): Promise<FileSystemDirectoryHandle> {
    let dir = root;
    for (const part of path.split("/").filter(Boolean)) {
      try {
        dir = await dir.getDirectoryHandle(part);
      } catch {
        throw new ToolError(`No folder at ${path}.`);
      }
    }
    return dir;
  }
  async function readFile(handle: FileSystemFileHandle): Promise<string> {
    const file = await handle.getFile();
    if (file.size > MAX_FILE_BYTES) throw new ToolError(`${handle.name} is larger than ${MAX_FILE_BYTES / 1000} KB.`);
    return file.text();
  }
  const entriesOf = (dir: FileSystemDirectoryHandle) =>
    (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();

  return {
    async read(path) {
      const parts = path.split("/").filter(Boolean);
      const name = parts.pop();
      if (!name) throw new ToolError("Give a file path.");
      const dir = await dirAt(parts.join("/"));
      try {
        return await readFile(await dir.getFileHandle(name));
      } catch (error) {
        if (error instanceof ToolError) throw error;
        throw new ToolError(`No file at ${path}.`);
      }
    },
    async list(path) {
      const dir = await dirAt(path);
      const out: FileEntry[] = [];
      for await (const entry of entriesOf(dir)) {
        if (entry.name.startsWith(".")) continue;
        out.push({ name: entry.name, type: entry.kind === "directory" ? "directory" : "file" });
        if (out.length >= 500) break;
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    },
    async search(path, query) {
      const out: { path: string; line: number; text: string }[] = [];
      let visited = 0;
      async function walk(dir: FileSystemDirectoryHandle, prefix: string, depth: number) {
        for await (const entry of entriesOf(dir)) {
          if (out.length >= MAX_MATCHES || visited > 400 || entry.name.startsWith(".") || entry.name === "node_modules") continue;
          const full = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.kind === "directory") {
            if (depth < 6) await walk(entry as FileSystemDirectoryHandle, full, depth + 1);
          } else if (TEXT_FILE.test(entry.name)) {
            visited++;
            try {
              searchText(full, await readFile(entry as FileSystemFileHandle), query, out);
            } catch {
              /* skip unreadable or large files */
            }
          }
        }
      }
      await walk(await dirAt(path), path, 0);
      return out;
    },
  };
}
