import { json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { cascadeDeleteCards } from "@/lib/api/cardLifecycle.js";
import { ensureColumn, requireProjectMembership } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { columnId } = params;

  const column = await ensureColumn(columnId);
  await requireProjectMembership(column.project_id, session.user.id, ["owner", "editor"]);

  const payload = await readJson(request);
  const updates = {};

  if (payload.name !== undefined) {
    const name = payload.name?.trim();
    if (!name) {
      throw badRequest("Column name cannot be empty");
    }
    updates.name = name;
  }

  if (payload.wip_limit !== undefined) {
    if (payload.wip_limit !== null && typeof payload.wip_limit !== "number") {
      throw badRequest("wip_limit must be a number or null");
    }
    updates.wip_limit = payload.wip_limit;
  }

  if (Object.keys(updates).length === 0) {
    throw badRequest("No valid fields to update");
  }

  updates.updated_at = new Date().toISOString();

  const result = await runQuery(
    r
      .table("columns")
      .get(columnId)
      .update(updates, { returnChanges: true })
  );

  const updated = result?.changes?.[0]?.new_val ?? { ...column, ...updates };
  return json({ column: updated });
});

export const DELETE = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { columnId } = params;

  const column = await ensureColumn(columnId);
  await requireProjectMembership(column.project_id, session.user.id, ["owner", "editor"]);

  const cardRows = await runQuery(
    r
      .table("cards")
      .getAll(columnId, { index: "column_id" })
      .pluck("id")
      .coerceTo("array")
  );
  const cardIds = cardRows.map((row) => row.id);

  await cascadeDeleteCards(cardIds);
  await runQuery(r.table("columns").get(columnId).delete());

  return noContent();
});
