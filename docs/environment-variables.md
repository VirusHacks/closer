# Environment variables

Copy [`.env.example`](../.env.example) to `.env.local` for development. In production set the same names in your host. Values marked *public* are bundled into the browser and must never hold a secret.

## Core

| Name | Required | What it is |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string. |
| `NEXT_PUBLIC_URL` | yes | The app's own address, for OAuth redirects and links. *public* |
| `CONNECTION_ENCRYPTION_KEY` | yes in production | Any long random string. Encrypts stored Jira tokens. Falls back to a key derived from `CLERK_SECRET_KEY` in development. |

## Sign-in (Clerk)

| Name | What it is |
|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk keys. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `..._SIGN_UP_URL` | `/sign-in`, `/sign-up`. *public* |
| `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`, `..._AFTER_SIGN_UP_URL` | `/work`. *public* |
| `WEBHOOK_SECRET` | Signing secret of the Clerk webhook pointed at `/api/clerk-webhook` (creates the user row). |

## AI

At least one key. Providers are tried in `LLM_PROVIDER_ORDER` with fallback.

| Name | What it is |
|---|---|
| `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_GENERATIVE_AI_API_KEY`), `OPENAI_API_KEY` | Provider keys. |
| `LLM_PROVIDER_ORDER` | For example `groq,openrouter,gemini,openai`. |
| `LLM_MODEL_FAST`, `LLM_MODEL_SMART` | Optional model overrides. |
| `LLM_TIMEOUT_MS` | Per-call timeout, default `20000`. |
| `LLM_DAILY_CALL_CAP`, `LLM_STATUS_PHRASING` | Reported by `/api/llm/health`; not enforced per user. |

## Connections

| Service | Variables | Redirect URL to register |
|---|---|---|
| Google (Gmail read and send) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `https://<host>/api/auth/google/callback` |
| Slack | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_REDIRECT_URI`, `NEXT_PUBLIC_SLACK_REDIRECT` (full authorize URL) | `https://<host>/api/auth/callback/slack` |
| GitHub App | `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `NEXT_PUBLIC_GITHUB_APP_CLIENT_ID` | `https://<host>/api/auth/callback/github` |
| GitHub OAuth app (instead) | `NEXT_PUBLIC_GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `https://<host>/api/auth/callback/github` |
| Notion, Discord (optional) | `NOTION_CLIENT_ID`, `NOTION_API_SECRET`, `NOTION_REDIRECT_URI`, `NEXT_PUBLIC_NOTION_AUTH_URL`; `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `NEXT_PUBLIC_DISCORD_REDIRECT` | `.../api/auth/callback/notion`, `.../discord` |
| Jira | none: each user adds a site URL, email and API token under **Connections → Jira** | webhook (optional): `https://<host>/api/integrations/jira/webhook?...` shown on the connection page |

**Slack scopes.** To catch DMs, `NEXT_PUBLIC_SLACK_REDIRECT` must request these user scopes, and users must reconnect after you add them:

```
chat:write channels:read groups:read mpim:read im:read
channels:history groups:history im:history mpim:history search:read users:read
```

The GitHub token needs `repo` scope (or the App needs contents and pull-request write) to open pull requests.

## Background jobs

| Name | What it is |
|---|---|
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | From Inngest Cloud. Not needed with the local dev server. |

## MCP server (on the developer's machine, not the app)

| Name | What it is |
|---|---|
| `COMMANDO_URL` | Closer's address, for example `https://closer.example.com`. |
| `COMMANDO_TOKEN` | A personal token from **Settings → Connect your editor**. |

## Tests

| Name | What it is |
|---|---|
| `TEST_DATABASE_URL` | Set by `scripts/test-db.sh` for the integration tests; you don't set it yourself. |
| `STRIPE_SECRET` | Billing (optional). |
