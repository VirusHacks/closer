#!/usr/bin/env bash
# Run database integration tests against a throwaway in-memory Postgres (PGlite).
# Nothing persists and no real database is touched.
#
#   scripts/test-db.sh            # schema push + integration tests
#   scripts/test-db.sh --migrate  # also verify the latest migration on old-schema data
#
# Requires: npx (downloads @electric-sql/pglite-socket on first use).
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGLITE_PORT:-54329}"
export TEST_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable&connection_limit=1&pgbouncer=true"
export DATABASE_URL="$TEST_DATABASE_URL"

run_checks() {
  set -euo pipefail
  if [[ "${1:-}" == "--migrate" ]]; then
    echo "==> migration check: old schema + data -> latest migration"
    latest="$(ls -d prisma/migrations/2*/ | sort | tail -1)"
    # Schema as it was before the latest migration was introduced.
    added_in="$(git log --diff-filter=A --format=%H -1 -- "$latest" || true)"
    before_ref="${added_in:+${added_in}^}"
    git show "${before_ref:-HEAD}:prisma/schema.prisma" > /tmp/commando-schema-before.prisma
    npx prisma db push --schema /tmp/commando-schema-before.prisma --skip-generate --accept-data-loss >/dev/null
    npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "User" ("clerkId","email","name","updatedAt") VALUES ('m1','m1@example.test','Migration User',NOW());
INSERT INTO "Project" ("id","name","key","ownerId","updatedAt") VALUES ('mp','Migration','MIG','m1',NOW());
INSERT INTO "Issue" ("id","number","title","status","projectId","reporterId","updatedAt") VALUES
 ('mi1',1,'Done before migration','DONE','mp','m1','2026-11-02 10:00:00'),
 ('mi2',2,'Still todo','TODO','mp','m1','2026-11-03 10:00:00');
SQL
    npx prisma db execute --schema prisma/schema.prisma --file "${latest}migration.sql"
    npx prisma db push --skip-generate | grep -q "already in sync" && echo "    schema matches after migration"
    node -e '
      const { PrismaClient } = require("@prisma/client"); const p = new PrismaClient();
      (async () => {
        const done = await p.issue.findUnique({ where: { id: "mi1" } });
        const todo = await p.issue.findUnique({ where: { id: "mi2" } });
        const events = await p.issueStatusChange.findMany({ where: { projectId: "mp" } });
        const ok = done.completedAt?.toISOString() === "2026-11-02T10:00:00.000Z" && todo.completedAt === null
          && events.length === 1 && events[0].source === "BACKFILL" && events[0].issueId === "mi1";
        console.log(ok ? "    backfill OK" : "    BACKFILL FAILED " + JSON.stringify({ done, todo, events }));
        await p.$disconnect(); process.exit(ok ? 0 : 1);
      })();'
  else
    npx prisma db push --skip-generate --accept-data-loss >/dev/null
  fi
  echo "==> integration tests"
  npx vitest run src/lib/issue-status src/lib/forecast/service.integration.test.ts src/lib/forecast/jobs.integration.test.ts src/lib/network/network.integration.test.ts src/lib/project-views/load-project-view.integration.test.ts src/lib/project-views/role-pages.integration.test.ts src/lib/integrations/jira/sync.integration.test.ts src/lib/work/model.integration.test.ts src/lib/pat.integration.test.ts src/lib/work/catch.integration.test.ts "src/app/(main)/(pages)/work/_actions.integration.test.ts" src/app/api/v1/v1.integration.test.ts src/lib/work/close.integration.test.ts
}

export -f run_checks
npx --yes -p @electric-sql/pglite-socket@0.3.5 pglite-server \
  --port="$PORT" --max-connections=1 --db=memory:// \
  --run "bash -c 'run_checks ${1:-}'" --exit-after-run
