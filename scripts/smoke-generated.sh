#!/usr/bin/env bash
# Calls the greet tool of a generated server with a 2026-07-28 request and
# checks the reply. Used by CI after starting the Python or Java project.
set -euo pipefail
URL="${1:-http://127.0.0.1:8000/mcp}"
BODY='{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"greet","arguments":{"name":"Ravi"},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"mcp-studio-ci","version":"0.1.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}'
for attempt in $(seq 1 60); do
  if reply=$(curl -sS --max-time 5 -X POST "$URL" \
      -H 'Content-Type: application/json' \
      -H 'Accept: application/json, text/event-stream' \
      -H 'MCP-Protocol-Version: 2026-07-28' \
      -H 'Mcp-Method: tools/call' \
      -H 'Mcp-Name: greet' \
      -d "$BODY" 2>/dev/null); then
    echo "$reply"
    echo "$reply" | grep -q 'Hello, Ravi! Welcome aboard.' && exit 0
    echo "Unexpected reply" >&2
    exit 1
  fi
  sleep 2
done
echo "Server did not answer at $URL" >&2
exit 1
