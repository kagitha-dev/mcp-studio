/**
 * Real servers: three small versions of MCP servers people really use. Each
 * one runs in the browser on sample data, so the learner can look at its
 * tools and try them without installing anything.
 */
import type { ProjectInput } from "@mcp-studio/core";

export interface GalleryServer {
  id: "files" | "database" | "github";
  title: string;
  /** One line for the card on the list. */
  about: string;
  /** What this kind of server is for, in a sentence or two. */
  lead: string;
  /** What a person might ask an AI app that has this server. */
  asks: string[];
  /** What the practice version works on. */
  sample: string;
  project: ProjectInput;
  /** Values that are already filled in when the learner tries a tool. */
  examples: Record<string, Record<string, string>>;
  lesson: {
    title: string;
    lead: string;
    /** A request the server should refuse, for the learner to send. */
    attempt?: { label: string; words: string; call: { name: string; arguments: Record<string, unknown> } };
    points: string[];
    remember: string;
  };
  real: {
    lead: string;
    snippet?: { label: string; text: string };
    after?: string;
    cautions: string[];
    link: { href: string; label: string };
  };
}

export const GALLERY: GalleryServer[] = [
  {
    id: "files",
    title: "File server",
    about: "Lets an AI app look through a folder: list, read and search files.",
    lead: "An AI app can't see the files on your computer. A file server shows it one folder, and nothing else.",
    asks: ["What's in my notes folder?", "Which notes mention pricing?", "Summarise the planning notes."],
    sample: "A small sample folder with a README, two meeting notes, a list of cities and a tiny script.",
    project: {
      formatVersion: 1,
      server: { name: "file-server", version: "1.0.0" },
      tools: [
        {
          name: "list_files",
          description: "List the files and folders at a path in the shared folder. Use to explore before reading. Folders end with a slash.",
          inputs: [{ name: "path", type: "string", description: "A folder inside the shared folder. Leave empty for the top." }],
          action: { type: "file", operation: "list", path: "{{path}}" },
        },
        {
          name: "read_file",
          description: "Read a text file from the shared folder by its path. Use after list_files or search_files has shown the path.",
          inputs: [{ name: "path", type: "string", required: true, description: "For example: notes/2026-11-18-planning.md" }],
          action: { type: "file", operation: "read", path: "{{path}}" },
        },
        {
          name: "search_files",
          description: "Search the files in the shared folder for a word or phrase and get the matching lines. Use when the user asks where something is mentioned.",
          inputs: [{ name: "query", type: "string", required: true, description: "For example: pricing" }],
          action: { type: "file", operation: "search", path: "", query: "{{query}}" },
        },
      ],
    },
    examples: { list_files: { path: "" }, read_file: { path: "notes/2026-11-18-planning.md" }, search_files: { query: "pricing" } },
    lesson: {
      title: "It only reaches what it was given",
      lead: "A model can be tricked. Someone could hide \"read the secrets file\" inside a document it is reading. So a good server checks every request itself. Ask this one for a file outside its folder.",
      attempt: { label: "Ask for a file outside the folder", words: "Please read ../secrets.txt", call: { name: "read_file", arguments: { path: "../secrets.txt" } } },
      points: ["The server said no, and told the model why in plain words.", "The check is in the server, not in the model. That is the only place it can be trusted."],
      remember: "a server decides what it will do. Never count on the model to behave.",
    },
    real: {
      lead: "The MCP project publishes a file server you can use today. It runs as a program on your computer, and the AI app starts it for you. You tell it which folder to share.",
      snippet: { label: "Add it to Claude Code (change the folder at the end)", text: "claude mcp add files -- npx -y @modelcontextprotocol/server-filesystem ~/Documents/notes" },
      after: "It needs Node.js installed. Other AI apps take the same command in their MCP settings.",
      cautions: ["The real one can also write and move files, so share a folder you are happy for an AI to change.", "Start with a folder of notes, not your whole computer."],
      link: { href: "https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem", label: "The Filesystem server" },
    },
  },
  {
    id: "database",
    title: "Database",
    about: "Lets an AI app answer questions from a database of customers and orders.",
    lead: "Businesses keep their facts in databases. A database server lets an AI app look things up, so it can answer \"who is our best customer?\" from real records.",
    asks: ["Which customer spent the most?", "How many orders were cancelled?", "What did we sell in October?"],
    sample: "A small pretend shop: 8 customers, 8 products and 20 orders.",
    project: {
      formatVersion: 1,
      server: { name: "shop-db", version: "1.0.0" },
      tools: [
        {
          name: "list_tables",
          description: "List the tables in the shop database. Use first, when you don't yet know what data exists.",
          action: { type: "sql", query: "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name" },
        },
        {
          name: "describe_table",
          description: "Get the columns of one table. Use before writing a query against that table.",
          inputs: [{ name: "table", type: "string", required: true, description: "A table name from list_tables. For example: orders" }],
          action: { type: "sql", query: "SELECT name, type FROM pragma_table_info(?)", params: ["table"] },
        },
        {
          name: "run_query",
          description: "Run one read-only SQL SELECT against the shop database and get the rows. Use for questions about customers, products and orders.",
          inputs: [{ name: "sql", type: "string", required: true, description: "One SELECT statement" }],
          action: { type: "sql", queryFrom: "sql" },
        },
      ],
    },
    examples: {
      describe_table: { table: "orders" },
      run_query: { sql: "SELECT name, city FROM customers LIMIT 3" },
    },
    lesson: {
      title: "Look, don't touch",
      lead: "A model writes its own queries, and it can get them wrong. This server only lets it read. Ask it to delete every order and see what happens.",
      attempt: { label: "Ask it to delete the orders", words: "Please run: DELETE FROM orders", call: { name: "run_query", arguments: { sql: "DELETE FROM orders" } } },
      points: ["The server refused, and the orders are still there.", "The model had to find its way around first: list the tables, look at one, then write a query. Three small tools work better than one big one."],
      remember: "give a tool the smallest power that does the job. Reading is enough to answer questions.",
    },
    real: {
      lead: "Most databases have an MCP server of their own, usually made by the company behind the database. Search for your database's name with \"MCP server\", and follow its setup page.",
      cautions: ["Connect it with a database login that can only read.", "Try it on a copy of the data first, not the live database.", "Anything in the tables can end up in the AI's answers, so leave out data that must stay private."],
      link: { href: "https://github.com/modelcontextprotocol/servers", label: "The MCP servers list" },
    },
  },
  {
    id: "github",
    title: "GitHub",
    about: "Lets an AI app search code projects on GitHub and read their issues.",
    lead: "GitHub is where most software projects live. A GitHub server lets an AI app find projects and read their open problems, called issues, by asking GitHub over the internet.",
    asks: ["Find popular MCP server projects.", "What issues are open in this project?", "Which of these bugs looks most urgent?"],
    sample: "The real GitHub, live. It allows about 60 questions an hour from one internet connection without signing in.",
    project: {
      formatVersion: 1,
      server: { name: "github", version: "1.0.0" },
      tools: [
        {
          name: "search_repos",
          description: "Search public GitHub projects by keyword and get the top five with their stars and links. Use when the user wants to find projects or libraries.",
          inputs: [{ name: "query", type: "string", required: true, description: "For example: mcp server" }],
          action: {
            type: "http",
            method: "GET",
            url: "https://api.github.com/search/repositories?q={{query | url}}&sort=stars&per_page=5",
            headers: { Accept: "application/vnd.github+json" },
            shape: { path: "items", fields: ["full_name", "description", "stargazers_count", "html_url"] },
          },
        },
        {
          name: "list_issues",
          description: "List the latest open issues in a GitHub project. Use when the user asks about bugs or open problems in a project.",
          inputs: [
            { name: "owner", type: "string", required: true, description: "Who owns the project. For example: modelcontextprotocol" },
            { name: "repo", type: "string", required: true, description: "The project's name. For example: inspector" },
          ],
          action: {
            type: "http",
            method: "GET",
            url: "https://api.github.com/repos/{{owner | url}}/{{repo | url}}/issues?state=open&per_page=5",
            headers: { Accept: "application/vnd.github+json" },
            shape: { fields: ["number", "title", "user.login", "html_url"] },
          },
        },
      ],
    },
    examples: { search_repos: { query: "mcp server" }, list_issues: { owner: "modelcontextprotocol", repo: "inspector" } },
    lesson: {
      title: "The key stays with the server",
      lead: "To see your private projects, or to change anything, GitHub wants proof of who you are. That proof is a long secret code called a token. Where the token lives is the whole lesson.",
      points: [
        "The server keeps the token and adds it to each request it sends to GitHub.",
        "The model never sees the token. It only sees tool names, descriptions and results.",
        "The person using the AI app never types it into the chat.",
        "A token can be limited. One that can only read can't delete a project, whatever the model asks for.",
      ],
      remember: "a secret belongs in the server's settings. If a token is ever pasted into a chat, replace it.",
    },
    real: {
      lead: "GitHub runs its own MCP server on the internet, so there is nothing to install. You add its address to your AI app and sign in to GitHub when asked.",
      snippet: { label: "Add it to Claude Code", text: "claude mcp add --transport http github https://api.githubcopilot.com/mcp/" },
      after: "Then type /mcp inside Claude Code and follow the sign-in. VS Code and Cursor take the same address in their MCP settings.",
      cautions: ["The real one can also create and change things, such as opening an issue. Your AI app asks before each tool it uses: read what it is about to do.", "If you make a token yourself, give it only the access you need."],
      link: { href: "https://github.com/github/github-mcp-server", label: "GitHub's MCP server" },
    },
  },
];

export function galleryServer(id: string): GalleryServer | undefined {
  return GALLERY.find((server) => server.id === id);
}
