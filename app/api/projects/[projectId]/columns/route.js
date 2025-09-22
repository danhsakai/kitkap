import { created, json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import {
  ensureProjectExists,
  requireProjectMembership,
} from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await requireProjectMembership(projectId, session.user.id);

  const columns = await runQuery(
    r
      .table("columns")
      .getAll(projectId, { index: "project_id" })
      .orderBy("sort")
      .coerceTo("array")
  );

  return json({ columns });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner", "editor"]);

  const payload = await readJson(request);

  const name = payload?.name?.trim();
  if (!name) {
    throw badRequest("Column name is required");
  }

  const wipLimit = payload?.wip_limit ?? null;
  if (wipLimit !== null && typeof wipLimit !== "number") {
    throw badRequest("wip_limit must be a number or null");
  }

  const customSort = typeof payload?.sort === "number" ? payload.sort : null;
  let sortValue = customSort;

  if (sortValue === null) {
    const lastColumn = await runQuery(
      r
        .table("columns")
        .getAll(projectId, { index: "project_id" })
        .orderBy(r.desc("sort"))
        .limit(1)
        .coerceTo("array")
    );

    if (lastColumn[0]?.sort !== undefined) {
      sortValue = lastColumn[0].sort + 1000;
    } else {
      sortValue = Date.now();
    }
  }

  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("columns")
      .insert(
        {
          project_id: projectId,
          name,
          sort: sortValue,
          wip_limit: wipLimit,
          created_at: now,
        },
        { returnChanges: true }
      )
  );

  const column = insertResult?.changes?.[0]?.new_val;
  return created({ column });
});
