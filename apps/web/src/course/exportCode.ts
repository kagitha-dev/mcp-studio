/**
 * Turns the learner's server into a small, runnable project on an official
 * MCP SDK: Python or Java. Pure functions, so tests and CI can build the
 * generated projects for real.
 */
import { allTools, GITHUB, hasWeather, REPO_FIELDS, WEATHER, type CourseInput, type CourseState, type CourseTool, type RepoField } from "./state";

export type Language = "python" | "java";
/** Which piece the learner is taking home. */
export type Kind = "server" | "client";

export interface ExportFile {
  path: string;
  content: string;
}

/** The SDK versions the generated projects pin. CI builds against exactly these. */
export const PINNED = {
  pythonSdk: "2.3.0",
  javaSdk: "2.2.0",
  jetty: "12.1.14",
  execPlugin: "3.5.0",
} as const;

export const PORT = 8000;

export const LANGUAGES: { id: Language; label: string; needs: string }[] = [
  { id: "python", label: "Python", needs: "Python 3.10 or newer" },
  { id: "java", label: "Java", needs: "Java 21 and Maven" },
];

/** The file worth peeking at: the one that holds the learner's own work. */
export function mainFile(language: Language, kind: Kind): string {
  if (language === "python") return kind === "server" ? "server.py" : "client.py";
  return kind === "server" ? "src/main/java/studio/Main.java" : "src/main/java/studio/Client.java";
}

type Part = { text: string } | { input: CourseInput; filter?: string };

const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;

type Replying = Pick<CourseTool, "reply" | "inputs">;

/** Splits the reply into plain text and the inputs dropped into it. */
export function replyParts(state: Replying): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of state.reply.matchAll(TOKEN)) {
    const [name = "", filter] = (match[1] ?? "").split("|").map((piece) => piece.trim());
    const input = state.inputs.find((candidate) => candidate.name === name);
    if (match.index > last) parts.push({ text: state.reply.slice(last, match.index) });
    // An unknown name is left as written, the same as the studio shows it.
    parts.push(input ? { input, filter } : { text: match[0] });
    last = match.index + match[0].length;
  }
  if (last < state.reply.length) parts.push({ text: state.reply.slice(last) });
  return parts;
}

/** A double-quoted string literal that is valid in both Python and Java. */
const quote = (text: string) => JSON.stringify(text);

/* ---------- The GitHub tool ---------- */

const usesGithub = (state: CourseState) => allTools(state).some((tool) => tool.kind === "github");
/** True when any tool asks a service on the internet. */
const asksInternet = (state: CourseState) => hasWeather(state) || usesGithub(state);
/** The GitHub address without the user and the question mark part, which the code adds itself. */
const GITHUB_USERS = GITHUB.url.slice(0, GITHUB.url.indexOf("{{"));
const GITHUB_REPOS_QUERY = GITHUB.url.slice(GITHUB.url.indexOf("?") + 1);
const githubFields = (tool: CourseTool): RepoField[] => REPO_FIELDS.map((field) => field.id).filter((id) => (tool.fields ?? []).includes(id));
/** The sentences around the list, with the user's name dropped in by the code. */
const around = (template: string) => template.split("{{username}}") as [string, string];

/* ---------- Python ---------- */

function pythonValue(part: { input: CourseInput; filter?: string }): string {
  const base = part.input.type === "number" ? `f"{${part.input.name}:g}"` : part.input.name;
  if (part.filter === "upper") return `${base}.upper()`;
  if (part.filter === "lower") return `${base}.lower()`;
  if (part.filter === "trim") return `${base}.strip()`;
  return base;
}

function pythonReply(state: Replying): string {
  const parts = replyParts(state);
  if (parts.length === 0) return '""';
  const simple = parts.every((part) => ("text" in part ? !/["\\{}\n\r]/.test(part.text) : !part.filter));
  if (simple) {
    const body = parts.map((part) => ("text" in part ? part.text : part.input.type === "number" ? `{${part.input.name}:g}` : `{${part.input.name}}`)).join("");
    return parts.some((part) => "input" in part) ? `f"${body}"` : `"${body}"`;
  }
  return parts.map((part) => ("text" in part ? quote(part.text) : pythonValue(part))).join(" + ");
}

function pythonTool(tool: CourseTool): string {
  const params = tool.inputs.map((input) => `${input.name}: ${input.type === "number" ? "float" : "str"}`).join(", ");
  if (tool.kind === "github") {
    const parts: Record<RepoField, string> = {
      language: `{repo['language'] or '-'}`,
      stars: `stars: {repo['stargazers_count']}`,
      description: `{repo['description'] or '-'}`,
      link: `{repo['html_url']}`,
    };
    const line = ["{repo['name']}", ...githubFields(tool).map((field) => parts[field])].join(" | ");
    const [headBefore, headAfter] = around(GITHUB.heading);
    const [emptyBefore, emptyAfter] = around(GITHUB.empty);
    return `# A tool that fetches real data: it asks GitHub on the internet.
@mcp.tool(description=${quote(tool.description.trim())})
def ${tool.name}(username: str) -> str:
    try:
        repos = _ask("${GITHUB_USERS}" + quote(username) + "/repos", sort="updated", per_page=10)
    except HTTPError as error:
        if error.code == 404:
            return f"GitHub has no user called {username}."
        return f"GitHub answered {error.code}. It allows about 60 questions an hour without signing in."
    except OSError as error:
        return f"GitHub could not be reached: {error}"
    if not repos:
        return f"${emptyBefore}{username}${emptyAfter}"
    # The result: one line for each project, with only what the AI needs.
    lines = [f"${line}" for repo in repos]
    return f"${headBefore}{username}${headAfter}\\n" + "\\n".join(lines)
`;
  }
  if (tool.kind === "weather") {
    return `# A tool that fetches real data: it asks a weather service on the internet.
@mcp.tool(description=${quote(tool.description.trim())})
def ${tool.name}(city: str) -> str:
    try:
        # First ask where the city is.
        places = _ask("${WEATHER.findPlace}", name=city, count=1).get("results")
        if not places:
            return f"I couldn't find a place called {city}."
        # Then ask for the weather there.
        now = _ask(
            "${WEATHER.forecast}",
            latitude=places[0]["latitude"],
            longitude=places[0]["longitude"],
            current="temperature_2m,wind_speed_10m",
        )["current"]
    except OSError as error:
        return f"The weather service could not be reached: {error}"
    return f"It is {now['temperature_2m']}°C in {city} right now, with wind at {now['wind_speed_10m']} km/h."
`;
  }
  return `@mcp.tool(description=${quote(tool.description.trim())})
def ${tool.name}(${params}) -> str:
    # The result: what the tool sends back.
    return ${pythonReply(tool)}
`;
}

function pythonServer(state: CourseState): string {
  const weather = asksInternet(state);
  const tools = allTools(state);
  return `"""${state.serverName}: an MCP server, built in MCP Studio."""
${
  weather
    ? `
import json
${usesGithub(state) ? "from urllib.error import HTTPError\n" : ""}from urllib.parse import ${usesGithub(state) ? "quote, " : ""}urlencode
from urllib.request import urlopen
`
    : ""
}
from mcp.server import MCPServer

# The server: a helper that gives AI apps new abilities.
mcp = MCPServer(${quote(state.serverName)}, version="0.1.0")
${
  weather
    ? `

def _ask(url: str, **params):
    """Asks a web service a question and reads its JSON answer."""
    with urlopen(f"{url}?{urlencode(params)}", timeout=10) as reply:
        return json.load(reply)
`
    : ""
}

# A tool: one job the server can do. The description is what the AI reads
# to decide when to use it. The function's parameters are the tool's inputs.
${tools.map(pythonTool).join("\n\n")}

if __name__ == "__main__":
    # Serves MCP at http://127.0.0.1:${PORT}/mcp
    mcp.run(transport="streamable-http", host="127.0.0.1", port=${PORT})
`;
}

/** "one tool, `greet`" or "3 tools: `greet`, `add` and `get_weather`". */
function toolList(state: CourseState): string {
  const names = allTools(state).map((tool) => `\`${tool.name}\``);
  if (names.length === 1) return `one tool, ${names[0]}`;
  return `${names.length} tools: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** How to plug the running server into real AI apps. The same in both READMEs. */
function useIt(state: CourseState): string {
  const url = `http://127.0.0.1:${PORT}/mcp`;
  return `## Use it in a real AI app

Keep the server running, then add its address to an AI app on the same computer.

**Claude Code**, in a terminal:

\`\`\`
claude mcp add --transport http ${state.serverName} ${url}
\`\`\`

**VS Code** (GitHub Copilot), in a file called \`.vscode/mcp.json\` in your project:

\`\`\`json
{ "servers": { ${quote(state.serverName)}: { "type": "http", "url": "${url}" } } }
\`\`\`

**Cursor**, in a file called \`.cursor/mcp.json\` in your project:

\`\`\`json
{ "mcpServers": { ${quote(state.serverName)}: { "url": "${url}" } } }
\`\`\`

Then ask the app something your tool can help with. It will find your tools by itself.
Step-by-step help: https://mcp.kagitha.com/#/connect
${usesGithub(state) ? "\nProject lists come from GitHub's public API (https://docs.github.com/en/rest), with no sign-in. It allows about 60 questions an hour from one internet connection.\n" : ""}${hasWeather(state) ? "\nWeather data comes from Open-Meteo (https://open-meteo.com), free and with no sign-up.\n" : ""}`;
}

function pythonReadme(state: CourseState): string {
  return `# ${state.serverName}

An MCP server with ${toolList(state)}, built in MCP Studio.
It uses the official MCP Python SDK.

## Run it

You need Python 3.10 or newer.

\`\`\`
python -m venv .venv
source .venv/bin/activate      # on Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
python server.py
\`\`\`

Your server is now running at \`http://127.0.0.1:${PORT}/mcp\`.

${useIt(state)}
## Change it

Everything is in \`server.py\`. Add another function with \`@mcp.tool(...)\` above it
to give your server another tool.
`;
}

/* ---------- Java ---------- */

function javaValue(part: { input: CourseInput; filter?: string }): string {
  const base = `text(request.arguments().get(${quote(part.input.name)}))`;
  if (part.filter === "upper") return `${base}.toUpperCase()`;
  if (part.filter === "lower") return `${base}.toLowerCase()`;
  if (part.filter === "trim") return `${base}.trim()`;
  return base;
}

function javaReply(state: Replying): string {
  const parts = replyParts(state);
  if (parts.length === 0) return '""';
  const joined = parts.map((part) => ("text" in part ? quote(part.text) : javaValue(part))).join(" + ");
  return "text" in parts[0]! ? joined : `"" + ${joined}`;
}

function javaSchema(state: Pick<CourseTool, "inputs">): string {
  const pad = "                    ";
  const properties = state.inputs
    .map((input) => {
      const description = input.example ? `, "description", ${quote(`For example: ${input.example}`)}` : "";
      return `${pad}        ${quote(input.name)}, Map.of("type", ${quote(input.type)}${description})`;
    })
    .join(",\n");
  const required = state.inputs.map((input) => quote(input.name)).join(", ");
  return `Map.of(
${pad}    "type", "object",
${pad}    "properties", Map.of(${properties ? `\n${properties}` : ""}),
${pad}    "required", List.of(${required}))`;
}

function javaTool(tool: CourseTool): string {
  const reply = tool.kind === "weather" ? `weather(text(request.arguments().get("city")))` : tool.kind === "github" ? `projects(text(request.arguments().get("username")))` : javaReply(tool);
  return `        // ${tool.kind === "weather" ? "A tool that fetches real data: it asks a weather service on the internet." : tool.kind === "github" ? "A tool that fetches real data: it asks GitHub on the internet." : "The description is what the AI reads to decide when to use the tool."}
        private final McpSyncTool ${tool.name} = McpSyncTool.of(
            Tool.builder(${quote(tool.name)}, ${javaSchema(tool)})
                .description(${quote(tool.description.trim())})
                .build(),
            // The result: what the tool sends back.
            (ctx, request) -> McpSyncResponse.result(CallToolResult.builder()
                .addContent(TextContent.builder(${reply}).build())
                .build()));
`;
}

const JAVA_WEATHER = `
    /** Asks a weather service on the internet for the weather in a city. */
    static String weather(String city) {
        try {
            HttpClient http = HttpClient.newHttpClient();
            // First ask where the city is.
            String place = get(http, "${WEATHER.findPlace}?count=1&name=" + URLEncoder.encode(city, StandardCharsets.UTF_8));
            String latitude = number(place, "latitude");
            String longitude = number(place, "longitude");
            if (latitude == null || longitude == null) {
                return "I couldn't find a place called " + city + ".";
            }
            // Then ask for the weather there.
            String now = get(http, "${WEATHER.forecast}?current=temperature_2m,wind_speed_10m&latitude=" + latitude + "&longitude=" + longitude);
            return "It is " + number(now, "temperature_2m") + "°C in " + city + " right now, with wind at " + number(now, "wind_speed_10m") + " km/h.";
        } catch (Exception error) {
            return "The weather service could not be reached: " + error.getMessage();
        }
    }

    /** Fetches a web address and returns what it answers. */
    static String get(HttpClient http, String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofString()).body();
    }
`;

/** Picks one number out of a JSON answer. A bigger project would use a JSON library. */
const JAVA_NUMBER = `
    /** Picks one number out of a JSON answer. A bigger project would use a JSON library. */
    static String number(String json, String name) {
        Matcher match = Pattern.compile("\\"" + name + "\\"\\\\s*:\\\\s*(-?[0-9.]+)").matcher(json);
        return match.find() ? match.group(1) : null;
    }
`;

/** The Java method behind the GitHub tool. It reads GitHub's answer with the standard library only. */
function javaGithub(tool: CourseTool): string {
  const parts: Record<RepoField, string> = {
    language: `string(project, "language")`,
    stars: `"stars: " + number(project, "stargazers_count")`,
    description: `string(project, "description")`,
    link: `"https://github.com/" + string(project, "full_name")`,
  };
  const line = [`string(project, "name")`, ...githubFields(tool).map((field) => parts[field])].join(` + " | " + `);
  const [headBefore, headAfter] = around(GITHUB.heading);
  const [emptyBefore, emptyAfter] = around(GITHUB.empty);
  return `
    /** Asks GitHub on the internet for a user's public projects. */
    static String projects(String username) {
        try {
            HttpClient http = HttpClient.newHttpClient();
            HttpRequest question = HttpRequest.newBuilder(URI.create("${GITHUB_USERS}" + URLEncoder.encode(username, StandardCharsets.UTF_8) + "/repos?${GITHUB_REPOS_QUERY}"))
                .header("Accept", "application/vnd.github+json")
                .build();
            HttpResponse<String> answer = http.send(question, HttpResponse.BodyHandlers.ofString());
            if (answer.statusCode() == 404) {
                return "GitHub has no user called " + username + ".";
            }
            if (answer.statusCode() != 200) {
                return "GitHub answered " + answer.statusCode() + ". It allows about 60 questions an hour without signing in.";
            }
            // In GitHub's answer, each project starts with its name and then its full name.
            // A bigger project would use a JSON library to read it.
            String[] projects = answer.body().split("(?=\\"name\\"\\\\s*:\\\\s*\\"[^\\"]*\\"\\\\s*,\\\\s*\\"full_name\\")");
            // The result: one line for each project, with only what the AI needs.
            StringBuilder lines = new StringBuilder();
            for (int i = 1; i < projects.length; i++) {
                String project = projects[i];
                lines.append("\\n").append(${line});
            }
            if (lines.length() == 0) {
                return ${quote(emptyBefore)} + username + ${quote(emptyAfter)};
            }
            return ${quote(headBefore)} + username + ${quote(headAfter)} + lines;
        } catch (Exception error) {
            return "GitHub could not be reached: " + error.getMessage();
        }
    }

    /** Picks one piece of text out of a JSON answer. A dash stands for "nothing there". */
    static String string(String json, String name) {
        Matcher match = Pattern.compile("\\"" + name + "\\"\\\\s*:\\\\s*\\"((?:[^\\"\\\\\\\\]|\\\\\\\\.)*)\\"").matcher(json);
        return match.find() ? match.group(1).replace("\\\\\\"", "\\"").replace("\\\\\\\\", "\\\\") : "-";
    }
`;
}

function javaMain(state: CourseState): string {
  const weather = asksInternet(state);
  const tools = allTools(state);
  return `package studio;

${
  weather
    ? `import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
`
    : ""
}import java.util.List;
import java.util.Map;
${
  weather
    ? `import java.util.regex.Matcher;
import java.util.regex.Pattern;
`
    : ""
}
import io.modelcontextprotocol.modern.McpSchema.CallToolResult;
import io.modelcontextprotocol.modern.McpSchema.Implementation;
import io.modelcontextprotocol.modern.McpSchema.TextContent;
import io.modelcontextprotocol.modern.McpSchema.Tool;
import io.modelcontextprotocol.modern.server.McpRequestContext;
import io.modelcontextprotocol.modern.server.McpServer;
import io.modelcontextprotocol.modern.server.McpSyncResponse;
import io.modelcontextprotocol.modern.server.feature.McpSyncTool;
import io.modelcontextprotocol.modern.server.feature.McpSyncToolRepository;
import io.modelcontextprotocol.modern.server.feature.ToolsFeature;
import io.modelcontextprotocol.modern.server.feature.ToolsPage;
import io.modelcontextprotocol.modern.server.transport.HttpServletMcpTransport;
import org.eclipse.jetty.ee11.servlet.ServletContextHandler;
import org.eclipse.jetty.ee11.servlet.ServletHolder;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;

/** ${state.serverName}: an MCP server, built in MCP Studio. */
public class Main {

    static final int PORT = ${PORT};

    public static void main(String[] args) throws Exception {
        // The server: a helper that gives AI apps new abilities.
        McpServer server = McpServer.builder()
            .serverInfo(Implementation.builder(${quote(state.serverName)}, "0.1.0").build())
            .feature(ToolsFeature.ofSync(new Tools()))
            .build();

        // Serve MCP at http://127.0.0.1:${PORT}/mcp
        HttpServletMcpTransport transport = HttpServletMcpTransport.builder(server).endpoint("/mcp").build();
        Server jetty = new Server();
        ServerConnector connector = new ServerConnector(jetty);
        connector.setHost("127.0.0.1");
        connector.setPort(PORT);
        jetty.addConnector(connector);
        ServletContextHandler context = new ServletContextHandler("/");
        ServletHolder holder = new ServletHolder(transport);
        holder.setAsyncSupported(true);
        context.addServlet(holder, "/mcp");
        jetty.setHandler(context);
        jetty.start();
        System.out.println(${quote(`${state.serverName} is running at http://127.0.0.1:${PORT}/mcp`)});
        jetty.join();
    }

    /** The tools this server offers. A tool is one job the server can do. */
    static class Tools implements McpSyncToolRepository {

${tools.map(javaTool).join("\n")}
        @Override
        public ToolsPage list(McpRequestContext ctx, String cursor) {
            return ToolsPage.of(List.of(${tools.map((tool) => `this.${tool.name}.definition()`).join(", ")}));
        }

        @Override
        public McpSyncTool find(McpRequestContext ctx, String name) {
${tools.map((tool) => `            if (${quote(tool.name)}.equals(name)) return this.${tool.name};`).join("\n")}
            return null;
        }
    }

    /** Shows an input as text, so 3 reads as "3" and not "3.0". */
    static String text(Object value) {
        if (value instanceof Number number && number.doubleValue() == Math.rint(number.doubleValue())) {
            return String.valueOf(number.longValue());
        }
        return String.valueOf(value);
    }
${hasWeather(state) ? JAVA_WEATHER : ""}${tools.filter((tool) => tool.kind === "github").slice(0, 1).map(javaGithub).join("")}${weather ? JAVA_NUMBER : ""}}
`;
}

function javaPom(name: string, mainClass: string, withWebServer: boolean): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <groupId>studio</groupId>
  <artifactId>${name.toLowerCase().replace(/[^a-z0-9.-]+/g, "-") || "mcp-project"}</artifactId>
  <version>0.1.0</version>

  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <exec.mainClass>${mainClass}</exec.mainClass>
  </properties>

  <dependencies>
    <!-- The official MCP Java SDK -->
    <dependency>
      <groupId>io.modelcontextprotocol.sdk</groupId>
      <artifactId>mcp</artifactId>
      <version>${PINNED.javaSdk}</version>
    </dependency>
${
  withWebServer
    ? `    <!-- A small web server to serve MCP over HTTP -->
    <dependency>
      <groupId>org.eclipse.jetty.ee11</groupId>
      <artifactId>jetty-ee11-servlet</artifactId>
      <version>${PINNED.jetty}</version>
    </dependency>
`
    : ""
}  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.codehaus.mojo</groupId>
        <artifactId>exec-maven-plugin</artifactId>
        <version>${PINNED.execPlugin}</version>
      </plugin>
    </plugins>
  </build>
</project>
`;
}

function javaReadme(state: CourseState): string {
  return `# ${state.serverName}

An MCP server with ${toolList(state)}, built in MCP Studio.
It uses the official MCP Java SDK.

## Run it

You need Java 21 or newer and Maven.

\`\`\`
mvn compile exec:java
\`\`\`

Your server is now running at \`http://127.0.0.1:${PORT}/mcp\`.

${useIt(state)}
## Change it

Everything is in \`src/main/java/studio/Main.java\`. Add another \`McpSyncTool\` to the
\`Tools\` class, and return it from \`list\` and \`find\`, to give your server another tool.
`;
}

/* ---------- The client ---------- */

/** The example values from chapter 1, as the arguments of a first call. */
function exampleArguments(state: CourseState): [string, string | number][] {
  return state.inputs.map((input) => {
    const example = input.example.trim();
    if (input.type === "number") return [input.name, Number.isFinite(Number(example)) && example !== "" ? Number(example) : 1];
    return [input.name, example || "example"];
  });
}

function pythonClient(state: CourseState): string {
  const args = exampleArguments(state)
    .map(([name, value]) => `${quote(name)}: ${JSON.stringify(value)}`)
    .join(", ");
  return `"""${state.clientName}: an MCP client, built in MCP Studio."""

import asyncio

from mcp import Client, Implementation

# Where your server is running. Start it first.
SERVER = "http://127.0.0.1:${PORT}/mcp"


async def main():
    # The client signs every message with its name.
    me = Implementation(name=${quote(state.clientName)}, version="0.1.0")

    # Connecting sends the first message: "Who are you?" (server/discover)
    async with Client(SERVER, client_info=me) as client:
        print("Connected to", client.server_info.name)

        # "What tools do you have?" (tools/list)
        listing = await client.list_tools()
        for tool in listing.tools:
            print("Tool:", tool.name, "-", tool.description)

        # "Please run this one." (tools/call)
        result = await client.call_tool(${quote(state.toolName)}, {${args}})
        for part in result.content:
            print("Reply:", part.text)


if __name__ == "__main__":
    asyncio.run(main())
`;
}

function pythonClientReadme(state: CourseState): string {
  return `# ${state.clientName}

An MCP client, built in MCP Studio. It talks to your \`${state.serverName}\` server
using the official MCP Python SDK.

## Run it

1. Start your server first (the download from chapter 1). It should be running at
   \`http://127.0.0.1:${PORT}/mcp\`.
2. In another terminal, run the client. You need Python 3.10 or newer.

\`\`\`
python -m venv .venv
source .venv/bin/activate      # on Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
python client.py
\`\`\`

It sends the same three messages you sent in chapter 2: who are you, what tools
do you have, and please run \`${state.toolName}\`.

## Change it

Everything is in \`client.py\`. Change \`SERVER\` to talk to a different MCP server,
or change the arguments passed to \`call_tool\`.
`;
}

function javaClient(state: CourseState): string {
  const args = exampleArguments(state)
    .map(([name, value]) => `${quote(name)}, ${JSON.stringify(value)}`)
    .join(", ");
  return `package studio;

import java.util.Map;

import io.modelcontextprotocol.modern.McpSchema.CallToolResult;
import io.modelcontextprotocol.modern.McpSchema.Implementation;
import io.modelcontextprotocol.modern.McpSchema.TextContent;
import io.modelcontextprotocol.modern.McpSchema.Tool;
import io.modelcontextprotocol.modern.client.McpClient;
import io.modelcontextprotocol.modern.client.McpSyncClient;
import io.modelcontextprotocol.modern.client.transport.HttpClientMcpTransport;

/** ${state.clientName}: an MCP client, built in MCP Studio. */
public class Client {

    // Where your server is running. Start it first.
    static final String SERVER = "http://127.0.0.1:${PORT}/mcp";

    public static void main(String[] args) {
        HttpClientMcpTransport transport = HttpClientMcpTransport.builder(SERVER).build();

        // The client signs every message with its name.
        McpSyncClient client = McpClient.sync(transport)
            .clientInfo(Implementation.builder(${quote(state.clientName)}, "0.1.0").build())
            .build();

        // "Who are you?" (server/discover)
        var server = client.discover();
        System.out.println("Connected. The server offers tools: " + (server.capabilities().tools() != null));

        // "What tools do you have?" (tools/list)
        for (Tool tool : client.listTools().list().tools()) {
            System.out.println("Tool: " + tool.name() + " - " + tool.description());
        }

        // "Please run this one." (tools/call)
        CallToolResult result = client.tool(${quote(state.toolName)})
            .arguments(Map.of(${args}))
            .call();
        for (var part : result.content()) {
            if (part instanceof TextContent text) {
                System.out.println("Reply: " + text.text());
            }
        }
    }
}
`;
}

function javaClientReadme(state: CourseState): string {
  return `# ${state.clientName}

An MCP client, built in MCP Studio. It talks to your \`${state.serverName}\` server
using the official MCP Java SDK.

## Run it

1. Start your server first (the download from chapter 1). It should be running at
   \`http://127.0.0.1:${PORT}/mcp\`.
2. In another terminal, run the client. You need Java 21 or newer and Maven.

\`\`\`
mvn compile exec:java
\`\`\`

It sends the same three messages you sent in chapter 2: who are you, what tools
do you have, and please run \`${state.toolName}\`.

## Change it

Everything is in \`src/main/java/studio/Client.java\`. Change \`SERVER\` to talk to a
different MCP server, or change the arguments of the tool call.
`;
}

/* ---------- Files and zip ---------- */

export function exportFiles(state: CourseState, language: Language, kind: Kind = "server"): ExportFile[] {
  const requirements = { path: "requirements.txt", content: `mcp==${PINNED.pythonSdk}\n` };
  if (kind === "client") {
    if (language === "python") return [{ path: "client.py", content: pythonClient(state) }, requirements, { path: "README.md", content: pythonClientReadme(state) }];
    return [
      { path: "src/main/java/studio/Client.java", content: javaClient(state) },
      { path: "pom.xml", content: javaPom(state.clientName, "studio.Client", false) },
      { path: "README.md", content: javaClientReadme(state) },
    ];
  }
  if (language === "python") return [{ path: "server.py", content: pythonServer(state) }, requirements, { path: "README.md", content: pythonReadme(state) }];
  return [
    { path: "src/main/java/studio/Main.java", content: javaMain(state) },
    { path: "pom.xml", content: javaPom(state.serverName, "studio.Main", true) },
    { path: "README.md", content: javaReadme(state) },
  ];
}

function projectName(state: CourseState, kind: Kind): string {
  return (kind === "server" ? state.serverName : state.clientName) || `mcp-${kind}`;
}

export function zipName(state: CourseState, language: Language, kind: Kind = "server"): string {
  return `${projectName(state, kind)}-${language}.zip`;
}

/** Builds the zip in the browser and hands it to the learner. Nothing is uploaded. */
export async function downloadZip(state: CourseState, language: Language, kind: Kind = "server"): Promise<void> {
  const { strToU8, zipSync } = await import("fflate");
  const folder = projectName(state, kind);
  const entries: Record<string, Uint8Array> = {};
  for (const file of exportFiles(state, language, kind)) entries[`${folder}/${file.path}`] = strToU8(file.content);
  const bytes = zipSync(entries);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = zipName(state, language, kind);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
