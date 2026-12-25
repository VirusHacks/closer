# Editor setup (MCP)

Closer gives the AI in your editor the same brief you see on the Work page, through a small MCP server that runs on your machine and calls Closer's `/api/v1/work` API with a personal token.

## 1. Build the server

```bash
cd mcp-server
npm install
npm run build        # writes mcp-server/dist/index.js
```

It isn't published to npm yet, so editors run it from this path.

## 2. Create a token

In Closer open **Settings → Connect your editor** (`/settings/editor`) and press **Create token**. The token (`cmd_…`) is shown once and stored only as a hash; you can revoke it at any time. The page then shows ready-made snippets with your token and the local server path filled in.

## 3. Add it to your editor

**Claude Code**

```bash
claude mcp add commando \
  --env COMMANDO_URL=https://your-closer-host \
  --env COMMANDO_TOKEN=cmd_xxx \
  -- node /absolute/path/to/closer/mcp-server/dist/index.js
```

**VS Code** (`.vscode/mcp.json`)

```json
{
  "servers": {
    "commando": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/closer/mcp-server/dist/index.js"],
      "env": { "COMMANDO_URL": "https://your-closer-host", "COMMANDO_TOKEN": "cmd_xxx" }
    }
  }
}
```

**Cursor** (`~/.cursor/mcp.json`): the same block under `"mcpServers"`.

The server and variable names still say `commando`; they will change with the npm release.

## 4. Use it

Ask your editor's AI in plain words, for example:

> Get my Commando brief for KAN-1, start a branch, and do the work. Use the Commando tools and edit the files; only run npm test.

then later:

> Now check my work against the brief.

## The tools

| Tool | What it does |
|---|---|
| `list_my_work` | Your open briefs: title, requester, due date, Done-when progress. |
| `get_brief` | The full brief: the ask, quoted Done-when points, decisions, sources, by item id. Given a Jira key, your AI finds the id through `list_my_work`. |
| `start_work` | Marks the brief in progress and records the repo and branch; creates the local branch if needed. |
| `suggest_tests` | Unit tests suggested from the Done-when points. |
| `check_my_work` | Collects the local `git diff` (and optionally runs your tests) and checks each point. Ticks need evidence. |
| `close_the_loop` | Without `confirm: true`, returns drafts for the PR, the Jira update and the reply. With `confirm: true`, sends the chosen steps. |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `401` from every tool | Token missing, mistyped or revoked. Create a new one. |
| Self-signed certificate error (local development) | Add `"NODE_TLS_REJECT_UNAUTHORIZED": "0"` to the `env` block. Never in production. |
| The AI can't find the brief for a Jira key | Press **Catch now** first, and check the ticket is assigned to you in the Jira mirror. |
