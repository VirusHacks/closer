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
| `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`, `..._AFTER_SIGN_UP_URL` | `/projects`. *public* |
| `WEBHOOK_SECRET` | Signing secret of the Clerk webhook pointed at `/api/clerk-webhook` (creates the user row). |

## AI (optional)

The forecast and the agents need no AI. A key adds plain-language explanations ("Why this plan?") and, if you opt in, AI-written status headlines. Providers are tried in `LLM_PROVIDER_ORDER` with fallback.

| Name | What it is |
|---|---|
| `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_GENERATIVE_AI_API_KEY`), `OPENAI_API_KEY` | Provider keys. |
| `LLM_PROVIDER_ORDER` | For example `groq,openrouter,gemini,openai`. |
| `LLM_MODEL_FAST`, `LLM_MODEL_SMART` | Optional model overrides. |
| `LLM_STATUS_PHRASING` | `false` (default) keeps status headlines deterministic; `true` lets the AI phrase them, still number-checked. |
| `LLM_TIMEOUT_MS` | Per-call timeout, default `20000`. |
| `LLM_DAILY_CALL_CAP` | Reported by `/api/llm/health`. |

## Jira

No app or variable: each project adds its Jira address, project key and access under **Projects → Import from Jira**.

| Jira | Access |
|---|---|
| Public (for example `issues.apache.org/jira`) | none |
| Jira Cloud (`*.atlassian.net`) | email + [API token](https://id.atlassian.com/manage-profile/security/api-tokens) |
| Server / Data Center | personal access token |

For instant sync, add the webhook URL shown in the project's **Settings → Jira** to Jira's admin webhooks; otherwise it syncs every 15 minutes.

## Other connections (optional)

The **Connections** page can link GitHub, Slack, Google, Notion and Discord. None of them is needed for the delivery flow.

| Service | Variables | Redirect URL to register |
|---|---|---|
| GitHub OAuth app | `NEXT_PUBLIC_GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `https://<host>/api/auth/callback/github` |
| GitHub App (instead, adds the commit webhook) | `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `NEXT_PUBLIC_GITHUB_APP_CLIENT_ID` | same |
| Slack | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_REDIRECT_URI`, `NEXT_PUBLIC_SLACK_REDIRECT` (full authorize URL) | `https://<host>/api/auth/callback/slack` |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `https://<host>/api/auth/google/callback` |
| Notion, Discord | `NOTION_CLIENT_ID`, `NOTION_API_SECRET`, `NOTION_REDIRECT_URI`, `NEXT_PUBLIC_NOTION_AUTH_URL`; `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `NEXT_PUBLIC_DISCORD_REDIRECT` | `.../api/auth/callback/notion`, `.../discord` |

## Background jobs

| Name | What it is |
|---|---|
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | From Inngest Cloud (or its Vercel integration). Not needed with the local dev server. |

## Prototype pages (optional)

| Name | What it is |
|---|---|
| `FORECAST_SERVICE_URL` | A separate Python service used by the sales dashboard's revenue forecast and segmentation. |
| `TAVUS_API_KEY`, `TAVUS_REPLICA_ID`, `TAVUS_PERSONA_ID` | Server-only keys for the sales video assistant (`/api/projects/[projectId]/sales/assistant`). Never use `NEXT_PUBLIC_` for the API key; if `NEXT_PUBLIC_TAVUS_API_KEY` was ever deployed, rotate it. |
| `STRIPE_SECRET` | Billing. |

## Tests

| Name | What it is |
|---|---|
| `TEST_DATABASE_URL` | Set by `scripts/test-db.sh` for the integration tests; you don't set it yourself. |
