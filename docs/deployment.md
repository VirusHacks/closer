# Deployment

Closer deploys as a standard Next.js app: **Vercel** for the app, a hosted **PostgreSQL** database, **Clerk** for sign-in and **Inngest Cloud** for the scheduled Jira sync and forecast refresh.

## 1. Database

Create a PostgreSQL database (for example Neon from the Vercel Marketplace) and create the tables once:

```bash
DATABASE_URL="<production url>" npx prisma migrate deploy
```

## 2. Vercel project

1. Import the repository (framework: Next.js, Node.js 22).
2. Add the variables from [Environment variables](environment-variables.md) for Production, including a new random `CONNECTION_ENCRYPTION_KEY`. Set `NEXT_PUBLIC_URL` to the deployment URL and the Clerk after-sign-in and after-sign-up URLs to `/projects`.
3. Deploy.

## 3. Services that need the deployed URL

| Service | What to update |
|---|---|
| Clerk | Add the domain; webhook `https://<host>/api/clerk-webhook` (`user.created`) → `WEBHOOK_SECRET`. |
| Inngest Cloud | Vercel integration, or app URL `https://<host>/api/inngest`; copy the event and signing keys. |
| Jira (per connection, optional) | Add the webhook URL shown in the project's **Settings → Jira** for instant sync. |
| GitHub, Slack, Google, Notion, Discord (optional) | Callback URLs listed in [Environment variables](environment-variables.md#other-connections-optional). |

## 4. Check it

1. Sign up; you land on **Projects**.
2. **Import from Jira → Try with Apache Kafka**, replay release 3.6.
3. Under **Manager**, open **Forecast**, then **Agents → Run check now**.
4. Approve the recommended plan, check the Developer, QA, Finance and Executive tabs, then **Undo**.
