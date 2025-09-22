import { created, json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

async function computeSort(cardId, explicitSort) {
  if (typeof explicitSort === "number") {
    return explicitSort;
  }

  const last = await runQuery(
    r
      .table("card_subtasks")
      .getAll(cardId, { index: "card_id" })
      .orderBy(r.desc("sort"))
      .limit(1)
      .coerceTo("array")
  );

  return last[0]?.sort !== undefined ? last[0].sort + 1000 : Date.now();
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  const subtasks = await runQuery(
    r
      .table("card_subtasks")
      .getAll(params.cardId, { index: "card_id" })
      .orderBy("sort")
      .coerceTo("array")
  );

  return json({ subtasks });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const title = payload?.title?.trim();
  if (!title) {
    throw badRequest("title is required");
  }

  const sortValue = await computeSort(params.cardId, payload.sort);
  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("card_subtasks")
      .insert(
        {
          card_id: params.cardId,
          title,
          done: Boolean(payload.done),
          sort: sortValue,
          created_at: now,
          updated_at: now,
        },
        { returnChanges: true }
      )
  );

  const subtask = insertResult?.changes?.[0]?.new_val;
  return created({ subtask });
});

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const subtaskId = payload.id ?? payload.subtaskId;
  if (!subtaskId) {
    throw badRequest("subtask id is required");
  }

  const subtask = await runQuery(r.table("card_subtasks").get(subtaskId));
  if (!subtask || subtask.card_id !== params.cardId) {
    throw notFound("Subtask not found");
  }

  const updates = {};
  if (payload.title !== undefined) {
    const title = payload.title?.trim();
    if (!title) {
      throw badRequest("title cannot be empty");
    }
    updates.title = title;
  }

  if (payload.done !== undefined) {
    updates.done = Boolean(payload.done);
  }

  if (payload.sort !== undefined) {
    updates.sort = await computeSort(params.cardId, payload.sort);
  }

  if (Object.keys(updates).length === 0) {
    throw badRequest("No valid fields to update");
  }

  updates.updated_at = new Date().toISOString();

  const result = await runQuery(
    r
      .table("card_subtasks")
      .get(subtaskId)
      .update(updates, { returnChanges: true })
  );

  const updated = result?.changes?.[0]?.new_val ?? { ...subtask, ...updates };
  return json({ subtask: updated });
});

export const DELETE = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const subtaskId = payload.id ?? payload.subtaskId;
  if (!subtaskId) {
    throw badRequest("subtask id is required");
  }

  const subtask = await runQuery(r.table("card_subtasks").get(subtaskId));
  if (!subtask || subtask.card_id !== params.cardId) {
    throw notFound("Subtask not found");
  }

  await runQuery(r.table("card_subtasks").get(subtaskId).delete());

  return noContent();
});
