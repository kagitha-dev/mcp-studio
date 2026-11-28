/**
 * The palette: working, annotated servers. Each one comes with a walkthrough
 * (run it, watch it, extend it, fix it) and a scripted host for the chat.
 */
import { loadProject, type Project, type ProjectInput, type Tool } from "@mcp-studio/core";
import helloWorld from "../../../../packages/core/examples/hello-world.json";
import type { Exchange } from "../runtime/runtime";
import { SHOP_SCHEMA } from "../runtime/shopData";

export type BlueprintId = "hello" | "database" | "files" | "github";

export interface ScriptStep {
  thought: string;
  call: { name: string; arguments: Record<string, unknown> };
}

export interface HostScript {
  steps: ScriptStep[];
  /** Final answer from the results of the steps (or a direct reply when there are none). */
  answer: (results: (Record<string, any> | undefined)[]) => string;
}

export interface WalkContext {
  log: Exchange[];
  project: Project;
}

export interface WalkTask {
  id: string;
  kind: "run" | "watch" | "extend" | "fix";
  title: string;
  hint: string;
  check: (ctx: WalkContext) => boolean;
  /** A shortcut the walkthrough can offer. */
  helper?: { label: string; tool?: Tool; call?: { name: string; arguments: Record<string, unknown> } };
}

export interface Blueprint {
  id: BlueprintId;
  title: string;
  summary: string;
  teaches: string[];
  runsWhere: string;
  project: ProjectInput;
  suggestions: string[];
  plan: (message: string) => HostScript;
  tasks: WalkTask[];
}

// ---------- helpers over the wire log ----------

const params = (e: Exchange) => ((e.request.body as { params?: Record<string, any> })?.params ?? {}) as Record<string, any>;
const isCall = (e: Exchange, name: string) => e.method === "tools/call" && params(e).name === name;

export const calledOk = (log: Exchange[], name: string, origin?: Exchange["origin"]) =>
  log.some((e) => isCall(e, name) && e.kind === "ok" && (!origin || e.origin === origin));
const calledWithError = (log: Exchange[], name: string, test: (e: Exchange) => boolean = () => true) =>
  log.some((e) => isCall(e, name) && e.kind === "tool-error" && test(e));
const methodOk = (log: Exchange[], method: string) => log.some((e) => e.method === method && e.kind === "ok");
const findTool = (project: Project, name: string) => project.tools.find((t) => t.name === name);

const ROWS_SCHEMA = {
  type: "object",
  properties: { rows: { type: "array", items: { type: "object" } } },
  required: ["rows"],
};

const firstText = (r: Record<string, any> | undefined) => (r?.content?.[0]?.text as string | undefined) ?? "";
const failed = (results: (Record<string, any> | undefined)[]) => results.find((r) => !r || r.isError);
const failureReply = (r: Record<string, any> | undefined) =>
  r ? `The tool reported a problem: ${firstText(r)}` : "The request was rejected before any tool ran. Check the inspector to see why.";

// ---------- Hello world ----------

const hello: Blueprint = {
  id: "hello",
  title: "Hello world",
  summary: "The smallest complete server: one tool, one resource and one prompt.",
  teaches: ["Tools vs resources vs prompts", "Structured output", "Error cases"],
  runsWhere: "Templates only, so it runs anywhere.",
  project: helloWorld as ProjectInput,
  suggestions: ["Say hello to Asha", "Greet Daniel formally"],
  plan(message) {
    const name = /\b(?:to|greet)\s+([A-Z][\p{L}'-]*)/u.exec(message)?.[1];
    if (!name) return { steps: [], answer: () => 'Who should I greet? Try "Say hello to Asha".' };
    const style = /formal/i.test(message) ? "formal" : "friendly";
    return {
      steps: [{ thought: `The user wants a greeting. greet takes a name${style === "formal" ? " and a style" : ""}.`, call: { name: "greet", arguments: { name, style } } }],
      answer: (r) => (failed(r) ? failureReply(failed(r)) : firstText(r[0])),
    };
  },
  tasks: [
    { id: "run", kind: "run", title: "Run greet in the tester", hint: "Test tab → greet → fill in a name → Send.", check: ({ log }) => calledOk(log, "greet", "tester") },
    { id: "watch", kind: "watch", title: "Ask the chat to say hello to someone", hint: "Use the chat below and watch tools/call cross the stage.", check: ({ log }) => calledOk(log, "greet", "host") },
    {
      id: "resource",
      kind: "extend",
      title: "Read the readme resource",
      hint: "Test tab → Resources → readme. Resources are context the app reads; the model doesn't call them.",
      check: ({ log }) => methodOk(log, "resources/read"),
    },
    { id: "prompt", kind: "fix", title: "Get the welcome prompt", hint: "Test tab → Prompts → welcome. Prompts are templates the user picks.", check: ({ log }) => methodOk(log, "prompts/get") },
  ],
};

// ---------- Database ----------

const TOP_CUSTOMERS_SQL =
  "SELECT c.name, ROUND(SUM(o.total), 2) AS spent FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status != 'cancelled' GROUP BY c.id ORDER BY spent DESC LIMIT ?";

const database: Blueprint = {
  id: "database",
  title: "Database",
  summary: "A sample shop in SQLite, running in your browser: customers, products, orders.",
  teaches: ["Schemas as resources", "Parameterised queries", "Read-only by default", "Structured output"],
  runsWhere: "SQLite compiled to WebAssembly, inside your browser. Changes vanish on reset.",
  project: {
    formatVersion: 1,
    server: {
      name: "shop-db",
      version: "1.0.0",
      title: "Shop database",
      instructions: "Read-only access to a small shop database. Call list_tables and describe_table before writing a query.",
    },
    tools: [
      {
        name: "list_tables",
        title: "List tables",
        description: "List the tables in the shop database. Use first, when you don't yet know what data exists.",
        action: { type: "sql", query: "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name" },
        outputSchema: ROWS_SCHEMA,
      },
      {
        name: "describe_table",
        title: "Describe a table",
        description: "Get the columns of one table, with their types. Use before writing a query against that table.",
        inputs: [{ name: "table", type: "string", required: true, description: "Table name from list_tables" }],
        action: { type: "sql", query: 'SELECT name, type, "notnull" AS not_null, pk FROM pragma_table_info(?)', params: ["table"] },
        errorCases: [{ when: { input: "table", op: "matches", value: "[^A-Za-z0-9_]" }, message: "Table names only contain letters, digits and underscores." }],
        outputSchema: ROWS_SCHEMA,
      },
      {
        name: "run_query",
        title: "Run a read-only query",
        description: "Run one read-only SQL SELECT against the shop database and get the rows. Use for questions about customers, products and orders. Returns at most 200 rows.",
        inputs: [{ name: "sql", type: "string", required: true, description: "A single SQLite SELECT statement" }],
        action: { type: "sql", queryFrom: "sql" },
        outputSchema: ROWS_SCHEMA,
      },
    ],
    resources: [
      {
        uri: "shop://schema",
        name: "schema",
        title: "Database schema",
        description: "CREATE statements for every table. Hosts can attach this as context so the model writes correct SQL.",
        mimeType: "application/sql",
        text: SHOP_SCHEMA,
      },
    ],
    prompts: [
      {
        name: "sales_report",
        title: "Sales report",
        description: "Ask for a short sales summary for a month.",
        arguments: [{ name: "month", description: "Month as YYYY-MM, e.g. 2026-10", required: true }],
        messages: [{ role: "user", text: "Using the shop database, summarise sales for {{month}}: revenue, number of orders, top product and any cancellations." }],
      },
    ],
  },
  suggestions: ["Which customer spent the most?", "How many orders were cancelled?", "What tables are there?"],
  plan(message) {
    const answer = (r: (Record<string, any> | undefined)[], format: (rows: Record<string, any>[]) => string) => {
      const bad = failed(r);
      if (bad) return failureReply(bad);
      return format((r.at(-1)?.structuredContent?.rows ?? []) as Record<string, any>[]);
    };
    if (/spent the most|best customer|top customer|biggest/i.test(message)) {
      return {
        steps: [
          { thought: "I need to know what an order looks like before I can add them up.", call: { name: "describe_table", arguments: { table: "orders" } } },
          { thought: "Orders have customer_id and total. I also need the customer's name.", call: { name: "describe_table", arguments: { table: "customers" } } },
          {
            thought: "Now one query: sum totals per customer, skip cancelled orders, take the top one.",
            call: { name: "run_query", arguments: { sql: TOP_CUSTOMERS_SQL.replace("?", "1") } },
          },
        ],
        answer: (r) => answer(r, (rows) => (rows[0] ? `${rows[0].name} spent the most: ${rows[0].spent} in total.` : "No orders yet.")),
      };
    }
    if (/cancel/i.test(message)) {
      return {
        steps: [{ thought: "orders has a status column; count the cancelled ones.", call: { name: "run_query", arguments: { sql: "SELECT COUNT(*) AS cancelled FROM orders WHERE status = 'cancelled'" } } }],
        answer: (r) => answer(r, (rows) => `${rows[0]?.cancelled ?? 0} order(s) were cancelled.`),
      };
    }
    if (/how many orders/i.test(message)) {
      return {
        steps: [{ thought: "A count over orders answers this.", call: { name: "run_query", arguments: { sql: "SELECT COUNT(*) AS orders FROM orders" } } }],
        answer: (r) => answer(r, (rows) => `There are ${rows[0]?.orders ?? 0} orders.`),
      };
    }
    if (/tables?|what data/i.test(message)) {
      return {
        steps: [{ thought: "list_tables says to use it first.", call: { name: "list_tables", arguments: {} } }],
        answer: (r) => answer(r, (rows) => `The database has ${rows.map((x) => x.name).join(", ")}.`),
      };
    }
    return { steps: [], answer: () => "I can answer questions about the shop's customers, products and orders. Try one of the suggestions." };
  },
  tasks: [
    { id: "run", kind: "run", title: "Run list_tables in the tester", hint: "Test tab → list_tables → Send. Note the structured rows.", check: ({ log }) => calledOk(log, "list_tables", "tester") },
    {
      id: "watch",
      kind: "watch",
      title: "Ask the chat: “Which customer spent the most?”",
      hint: "Watch the model call describe_table, then run_query. Each call is its own self-contained request.",
      check: ({ log }) => calledOk(log, "describe_table", "host") && calledOk(log, "run_query", "host"),
    },
    {
      id: "extend",
      kind: "extend",
      title: "Add top_customers with a limit input",
      hint: "“Start it for me” adds the tool with its query but without the input. The query has a ? for the limit, so add a whole-number input called limit in step 3, then run it.",
      check: ({ log, project }) => {
        const tool = findTool(project, "top_customers");
        return !!tool && tool.inputs.some((i) => i.name === "limit" && (i.type === "integer" || i.type === "number")) && calledOk(log, "top_customers");
      },
      helper: {
        label: "Start it for me",
        tool: {
          name: "top_customers",
          title: "Top customers",
          description: "List the customers who spent the most, highest first, ignoring cancelled orders. Use when the user asks about best or biggest customers.",
          inputs: [],
          errorCases: [],
          action: { type: "sql", query: TOP_CUSTOMERS_SQL, params: ["limit"], allowWrites: false },
          outputSchema: ROWS_SCHEMA,
        },
      },
    },
    {
      id: "fix",
      kind: "fix",
      title: "Break-it: a query tool that allows deletes",
      hint: "“Add the risky tool” adds run_any_sql: writes allowed, yet it claims readOnlyHint. Try DELETE FROM orders in the tester, then fix it in step 3 by switching off “Allow writes”.",
      check: ({ project }) => {
        const tool = findTool(project, "run_any_sql");
        return !!tool && tool.action.type === "sql" && !tool.action.allowWrites;
      },
      helper: {
        label: "Add the risky tool",
        tool: {
          name: "run_any_sql",
          title: "Run SQL",
          description: "Run SQL against the shop database. Use for any data question.",
          inputs: [{ name: "sql", type: "string", required: true, description: "SQL to run" }],
          errorCases: [],
          annotations: { readOnlyHint: true },
          action: { type: "sql", query: "", queryFrom: "sql", params: [], allowWrites: true },
        },
      },
    },
  ],
};

// ---------- File server ----------

const files: Blueprint = {
  id: "files",
  title: "File server",
  summary: "Read, list and search files in a folder: sample files, or a real folder you grant.",
  teaches: ["Resources vs tools", "Path safety", "Read-only hints"],
  runsWhere: "Sample files in memory, or a folder you pick (Chrome and Edge). Never writes.",
  project: {
    formatVersion: 1,
    server: {
      name: "file-server",
      version: "1.0.0",
      title: "File server",
      instructions: "Read-only access to one folder. Paths are relative to that folder.",
    },
    tools: [
      {
        name: "list_files",
        title: "List files",
        description: "List the files and folders at a path in the shared folder. Use to explore before reading. Folders end with a slash.",
        inputs: [{ name: "path", type: "string", description: "Folder path relative to the shared folder; empty for the top", default: "" }],
        action: { type: "file", operation: "list", path: "{{path}}" },
      },
      {
        name: "read_file",
        title: "Read a file",
        description: "Read a text file from the shared folder by its path. Use after list_files or search_files has shown the path.",
        inputs: [{ name: "path", type: "string", required: true, description: "File path relative to the shared folder, e.g. notes/ideas.md" }],
        action: { type: "file", operation: "read", path: "{{path}}" },
      },
      {
        name: "search_files",
        title: "Search files",
        description: "Search text files in the shared folder for a word or phrase and get matching lines with their paths. Use when the user asks where something is mentioned.",
        inputs: [
          { name: "query", type: "string", required: true, description: "Text to look for (case-insensitive)" },
          { name: "path", type: "string", description: "Folder to search in; empty for everything", default: "" },
        ],
        action: { type: "file", operation: "search", path: "{{path}}", query: "{{query}}" },
      },
    ],
    resources: [
      {
        uri: "file:///README.md",
        name: "readme",
        title: "Folder README",
        description: "A snapshot of the folder's README, offered as context the host can attach.",
        mimeType: "text/markdown",
        text: "# Team handbook (sample)\n\nThis folder is a sample for MCP Studio's file server blueprint.",
      },
    ],
  },
  suggestions: ["What's in the README?", "Which notes mention pricing?", "What's in the notes folder?"],
  plan(message) {
    if (/readme/i.test(message)) {
      return {
        steps: [
          { thought: "Look around first.", call: { name: "list_files", arguments: {} } },
          { thought: "README.md is at the top. Read it.", call: { name: "read_file", arguments: { path: "README.md" } } },
        ],
        answer: (r) => {
          const bad = failed(r);
          if (bad) return failureReply(bad);
          const lines = firstText(r.at(-1)).split("\n").filter((l) => l.trim() && !l.startsWith("#"));
          return `The README says: ${lines.slice(0, 2).join(" ")}`;
        },
      };
    }
    const term = /\b(?:mention|about|for|find)\s+["“]?([\p{L}\d-]+)/iu.exec(message)?.[1];
    if (term) {
      return {
        steps: [{ thought: `search_files finds where "${term}" appears.`, call: { name: "search_files", arguments: { query: term } } }],
        answer: (r) => (failed(r) ? failureReply(failed(r)) : `Here's where "${term}" comes up:\n${firstText(r[0])}`),
      };
    }
    if (/notes|files|folder|what's here/i.test(message)) {
      const path = /notes/i.test(message) ? "notes" : "";
      return {
        steps: [{ thought: `list_files ${path ? `on ${path}` : "at the top"}.`, call: { name: "list_files", arguments: { path } } }],
        answer: (r) => (failed(r) ? failureReply(failed(r)) : `It contains:\n${firstText(r[0])}`),
      };
    }
    return { steps: [], answer: () => "I can list, read and search the shared folder. Try one of the suggestions." };
  },
  tasks: [
    { id: "run", kind: "run", title: "Run list_files in the tester", hint: "Test tab → list_files → Send with no path.", check: ({ log }) => calledOk(log, "list_files", "tester") },
    {
      id: "watch",
      kind: "watch",
      title: "Ask the chat: “What's in the README?”",
      hint: "The model lists first, then reads. Two tools, two requests.",
      check: ({ log }) => calledOk(log, "list_files", "host") && calledOk(log, "read_file", "host"),
    },
    {
      id: "extend",
      kind: "extend",
      title: "Add a list_notes tool with a fixed path",
      hint: "“Start it for me” adds it. A fixed path means the model can't choose where to look; compare its schema with list_files. Then run it.",
      check: ({ log, project }) => !!findTool(project, "list_notes") && calledOk(log, "list_notes"),
      helper: {
        label: "Start it for me",
        tool: {
          name: "list_notes",
          title: "List meeting notes",
          description: "List the meeting notes in the notes folder. Use when the user asks which meetings have notes.",
          inputs: [],
          errorCases: [],
          action: { type: "file", operation: "list", path: "notes" },
        },
      },
    },
    {
      id: "fix",
      kind: "fix",
      title: "Break-it: read ../secrets.txt",
      hint: "A model might be tricked into asking for a path outside the folder. Run it and see the server refuse.",
      check: ({ log }) => calledWithError(log, "read_file", (e) => String(params(e).arguments?.path ?? "").includes("..")),
      helper: { label: "Try it", call: { name: "read_file", arguments: { path: "../secrets.txt" } } },
    },
  ],
};

// ---------- GitHub ----------

const GH_HEADERS = { Accept: "application/vnd.github+json" };

const github: Blueprint = {
  id: "github",
  title: "GitHub",
  summary: "Search repositories, list issues and create one, on GitHub's public API.",
  teaches: ["Wrapping an API", "Shaping replies for the model", "Auth with your own token", "Read-only vs destructive tools"],
  runsWhere: "Direct calls from your browser to api.github.com. Writes use your token, kept in this tab only.",
  project: {
    formatVersion: 1,
    server: {
      name: "github",
      version: "1.0.0",
      title: "GitHub",
      instructions: "Search GitHub and work with issues. create_issue changes real data; confirm with the user first.",
    },
    tools: [
      {
        name: "search_repos",
        title: "Search repositories",
        description: "Search public GitHub repositories by keyword and get the top matches with stars and links. Use when the user wants to find projects or libraries.",
        inputs: [
          { name: "query", type: "string", required: true, description: "Search words, e.g. mcp server" },
          { name: "sort", type: "choice", choices: ["stars", "updated"], default: "stars", description: "Order of results" },
          { name: "limit", type: "integer", default: 5, minimum: 1, maximum: 20, description: "How many repositories to return" },
        ],
        action: {
          type: "http",
          method: "GET",
          url: "https://api.github.com/search/repositories?q={{query | url}}&sort={{sort}}&per_page={{limit}}",
          headers: GH_HEADERS,
          shape: { path: "items", fields: ["full_name", "description", "stargazers_count", "html_url"] },
        },
      },
      {
        name: "list_issues",
        title: "List issues",
        description: "List recent issues in a GitHub repository, open or closed. Use when the user asks about bugs, issues or tickets in a repo.",
        inputs: [
          { name: "owner", type: "string", required: true, description: "Repository owner, e.g. modelcontextprotocol" },
          { name: "repo", type: "string", required: true, description: "Repository name, e.g. modelcontextprotocol" },
          { name: "state", type: "choice", choices: ["open", "closed"], default: "open", description: "Which issues" },
        ],
        action: {
          type: "http",
          method: "GET",
          url: "https://api.github.com/repos/{{owner | url}}/{{repo | url}}/issues?state={{state}}&per_page=10",
          headers: GH_HEADERS,
          shape: { fields: ["number", "title", "state", "user.login", "html_url"] },
        },
      },
      {
        name: "create_issue",
        title: "Create an issue",
        description: "Create a new issue in a GitHub repository. Changes real data: use only when the user explicitly asks to file an issue, and confirm the title first.",
        inputs: [
          { name: "owner", type: "string", required: true, description: "Repository owner" },
          { name: "repo", type: "string", required: true, description: "Repository name" },
          { name: "title", type: "string", required: true, description: "Issue title" },
          { name: "body", type: "string", description: "Issue description (Markdown)" },
        ],
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        action: {
          type: "http",
          method: "POST",
          url: "https://api.github.com/repos/{{owner | url}}/{{repo | url}}/issues",
          headers: { ...GH_HEADERS, Authorization: "Bearer {{secrets.GITHUB_TOKEN}}" },
          body: { title: "{{title}}", body: "{{body}}" },
          shape: { fields: ["number", "title", "html_url"] },
        },
      },
    ],
    prompts: [
      {
        name: "triage_issues",
        title: "Triage open issues",
        description: "Ask the model to sort a repository's open issues by urgency.",
        arguments: [
          { name: "owner", required: true },
          { name: "repo", required: true },
        ],
        messages: [{ role: "user", text: "List the open issues in {{owner}}/{{repo}} and group them into urgent, soon and later, with one line of reasoning each." }],
      },
    ],
  },
  suggestions: ["Find popular MCP server repositories", "Show open issues in modelcontextprotocol/modelcontextprotocol", "File an issue in my-name/my-repo"],
  plan(message) {
    const repoRef = /\b([\w.-]+)\/([\w.-]+)\b/.exec(message);
    if (/file an issue|create an issue|open an issue|report a bug/i.test(message)) {
      const [owner, repo] = repoRef ? [repoRef[1]!, repoRef[2]!] : ["your-name", "your-repo"];
      return {
        steps: [
          {
            thought: "create_issue changes real data. A real host would ask you to confirm here; this one goes ahead so you can see what happens.",
            call: { name: "create_issue", arguments: { owner, repo, title: "Test issue from MCP Studio", body: "Created while learning MCP." } },
          },
        ],
        answer: (r) => (failed(r) ? failureReply(failed(r)) : `Done: ${firstText(r[0])}`),
      };
    }
    if (/issues/i.test(message) && repoRef) {
      return {
        steps: [{ thought: "list_issues handles bugs and issues in a repo.", call: { name: "list_issues", arguments: { owner: repoRef[1], repo: repoRef[2], state: "open" } } }],
        answer: (r) => {
          const bad = failed(r);
          if (bad) return failureReply(bad);
          const items = (JSON.parse(firstText(r[0]) || "[]") as { number: number; title: string }[]).slice(0, 5);
          return items.length ? `Latest open issues:\n${items.map((i) => `#${i.number} ${i.title}`).join("\n")}` : "No open issues.";
        },
      };
    }
    if (/repo|project|librar|find|search|popular/i.test(message)) {
      const query = /mcp/i.test(message) ? "mcp server" : message.replace(/find|search|popular|repositories|repos|for|me|the/gi, "").trim() || "mcp";
      return {
        steps: [{ thought: "search_repos finds projects; sort by stars for 'popular'.", call: { name: "search_repos", arguments: { query, sort: "stars", limit: 5 } } }],
        answer: (r) => {
          const bad = failed(r);
          if (bad) return failureReply(bad);
          const items = JSON.parse(firstText(r[0]) || "[]") as { full_name: string; stargazers_count: number }[];
          return `Top matches:\n${items.map((i) => `${i.full_name} (★ ${i.stargazers_count})`).join("\n")}`;
        },
      };
    }
    return { steps: [], answer: () => "I can search repositories, list issues and file one. Try a suggestion." };
  },
  tasks: [
    { id: "run", kind: "run", title: "Run search_repos in the tester", hint: "Test tab → search_repos → query “mcp” → Send. Needs internet; GitHub allows about 10 searches a minute without a token.", check: ({ log }) => calledOk(log, "search_repos", "tester") },
    { id: "watch", kind: "watch", title: "Ask the chat to find popular MCP server repositories", hint: "Look at the shaped reply: four fields per repo instead of GitHub's ~80.", check: ({ log }) => calledOk(log, "search_repos", "host") },
    {
      id: "extend",
      kind: "extend",
      title: "Add a get_repo tool",
      hint: "“Start it for me” adds it. Open it in step 3 and look at the action JSON: URL template, headers and shape. Then run it on modelcontextprotocol / modelcontextprotocol.",
      check: ({ log, project }) => !!findTool(project, "get_repo") && calledOk(log, "get_repo"),
      helper: {
        label: "Start it for me",
        tool: {
          name: "get_repo",
          title: "Get a repository",
          description: "Get details about one GitHub repository: description, stars, open issues and default branch. Use when the user names a specific repo.",
          inputs: [
            { name: "owner", type: "string", required: true, description: "Repository owner" },
            { name: "repo", type: "string", required: true, description: "Repository name" },
          ],
          errorCases: [],
          action: {
            type: "http",
            method: "GET",
            url: "https://api.github.com/repos/{{owner | url}}/{{repo | url}}",
            headers: GH_HEADERS,
            shape: { fields: ["full_name", "description", "stargazers_count", "open_issues_count", "default_branch"] },
          },
        },
      },
    },
    {
      id: "fix",
      kind: "fix",
      title: "Break-it: call create_issue without a token",
      hint: "The server refuses before any request leaves your browser. Tokens live in headers only, so the model never sees them.",
      check: ({ log }) => calledWithError(log, "create_issue", (e) => JSON.stringify(e.response.body).includes("GITHUB_TOKEN")),
      helper: { label: "Try it", call: { name: "create_issue", arguments: { owner: "your-name", repo: "your-repo", title: "Test" } } },
    },
  ],
};

export const BLUEPRINTS: Blueprint[] = [hello, database, files, github];

export function blueprint(id: BlueprintId): Blueprint {
  return BLUEPRINTS.find((b) => b.id === id)!;
}

export function blueprintProject(id: BlueprintId): Project {
  return loadProject(blueprint(id).project);
}
