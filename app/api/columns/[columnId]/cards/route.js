import { created, json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { ensureColumn, requireProjectMembership } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

const STATUS_VALUES = new Set(["todo", "in_progress", "blocked", "done"]);
const PRIORITY_VALUES = new Set(["low", "medium", "high", "urgent"]);

function normalizeOptionalDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw badRequest("Invalid date value");
  }

  return date.toISOString();
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { columnId } = params;

  const column = await ensureColumn(columnId);
  await requireProjectMembership(column.project_id, session.user.id);

  const cards = await runQuery(
    r
      .table("cards")
      .getAll(columnId, { index: "column_id" })
      .orderBy("sort")
      .coerceTo("array")
  );

  return json({ cards });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { columnId } = params;

  const column = await ensureColumn(columnId);
  await requireProjectMembership(column.project_id, session.user.id, ["owner", "editor"]);

  const payload = await readJson(request);
  const title = payload?.title?.trim();
  if (!title) {
    throw badRequest("Card title is required");
  }

  const status = (payload.status ?? "todo").toLowerCase();
  if (!STATUS_VALUES.has(status)) {
    throw badRequest("Invalid status value");
  }

  const priority = (payload.priority ?? "medium").toLowerCase();
  if (!PRIORITY_VALUES.has(priority)) {
    throw badRequest("Invalid priority value");
  }

  const lastCard = await runQuery(
    r
      .table("cards")
      .getAll(columnId, { index: "column_id" })
      .orderBy(r.desc("sort"))
      .limit(1)
      .coerceTo("array")
  );

  let sortValue = typeof payload.sort === "number" ? payload.sort : null;
  if (sortValue === null) {
    sortValue = lastCard[0]?.sort !== undefined ? lastCard[0].sort + 1000 : Date.now();
  }

  const now = new Date().toISOString();

  const cardDoc = {
    project_id: column.project_id,
    column_id: columnId,
    title,
    description: payload.description ?? "",
    status,
    priority,
    cover_image: payload.cover_image ?? null,
    start_at: normalizeOptionalDate(payload.start_at),
    due_at: normalizeOptionalDate(payload.due_at),
    remind_at: normalizeOptionalDate(payload.remind_at),
    progress: typeof payload.progress === "number" ? payload.progress : 0,
    sort: sortValue,
    created_by: session.user.id,
    created_at: now,
    updated_at: now,
  };

  const insertResult = await runQuery(
    r.table("cards").insert(cardDoc, { returnChanges: true })
  );

  const card = insertResult?.changes?.[0]?.new_val;
  return created({ card });
});
