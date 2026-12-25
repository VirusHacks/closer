# Deployment

Closer deploys as a standard Next.js app: **Vercel** for the app, a hosted **PostgreSQL** database, **Clerk** for sign-in and **Inngest Cloud** for the scheduled catch and Jira sync.

## 1. Database

Create a PostgreSQL database (for example Neon from the Vercel Marketplace) and create the tables once:

```bash
DATABASE_URL="<production url>" npx prisma migrate deploy
```

## 2. Vercel project

1. Import the repository (framework: Next.js, Node.js 22).
2. Add every variable from [Environment variables](environment-variables.md) for Production, including a new random `CONNECTION_ENCRYPTION_KEY`. Set `NEXT_PUBLIC_URL` to the deployment URL and the Clerk after-sign-in URLs to `/work`.
3. Deploy.

## 3. Services that need the deployed URL

| Service | What to update |
|---|---|
| Clerk | Add the domain; webhook `https://<host>/api/clerk-webhook` (`user.created`) → `WEBHOOK_SECRET`. |
| Google Cloud OAuth client | Redirect `https://<host>/api/auth/google/callback`; Gmail read and send scopes; add test users while in testing. |
| Slack app | Redirect `https://<host>/api/auth/callback/slack`; the user scopes above; update `NEXT_PUBLIC_SLACK_REDIRECT`. |
| GitHub App or OAuth app | Callback `https://<host>/api/auth/callback/github`. |
| Inngest Cloud | Vercel integration, or app URL `https://<host>/api/inngest`; copy the event and signing keys. |
| Jira (per connection, optional) | Add the webhook URL shown on the connection page for instant sync; otherwise it syncs every 15 minutes. |

## 4. Editors

Developers build `mcp-server` locally and point it at the deployment: `COMMANDO_URL=https://<host>` plus a token from **Settings → Connect your editor**. See [Editor setup](editor-setup.md).

## 5. Check it

1. Sign up; connect Google, Slack, GitHub and a test Jira project.
2. Send yourself a request by email, follow up on Slack, then press **Catch now**: one item, with both sources.
3. From your editor: get the brief, make the change, check it.
4. Close the loop in a test repository and confirm the PR, the Jira transition and the threaded reply.
