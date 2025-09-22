import { json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { cascadeDeleteCards } from "@/lib/api/cardLifecycle.js";
import { requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

const STATUS_VALUES = new Set(["todo", "in_progress", "blocked", "done"]);
const PRIORITY_VALUES = new Set(["low", "medium", "high", "urgent"]);

function normalizeOptionalDate(value) {
  if (value === null || value === undefined || value === "") {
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
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  return json({ card });
});

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const updates = {};

  if (payload.title !== undefined) {
    const title = payload.title?.trim();
    if (!title) {
      throw badRequest("Title cannot be empty");
    }
    updates.title = title;
  }

  if (payload.description !== undefined) {
    updates.description = payload.description ?? "";
  }

  if (payload.status !== undefined) {
    const status = payload.status.toLowerCase();
    if (!STATUS_VALUES.has(status)) {
      throw badRequest("Invalid status value");
    }
    updates.status = status;
  }

  if (payload.priority !== undefined) {
    const priority = payload.priority.toLowerCase();
    if (!PRIORITY_VALUES.has(priority)) {
      throw badRequest("Invalid priority value");
    }
    updates.priority = priority;
  }

  if (payload.cover_image !== undefined) {
    updates.cover_image = payload.cover_image ?? null;
  }

  if (payload.start_at !== undefined) {
    updates.start_at = normalizeOptionalDate(payload.start_at);
  }

  if (payload.due_at !== undefined) {
    updates.due_at = normalizeOptionalDate(payload.due_at);
  }

  if (payload.remind_at !== undefined) {
    updates.remind_at = normalizeOptionalDate(payload.remind_at);
  }

  if (payload.progress !== undefined) {
    if (typeof payload.progress !== "number" || payload.progress < 0 || payload.progress > 100) {
      throw badRequest("Progress must be between 0 and 100");
    }
    updates.progress = payload.progress;
  }

  if (payload.sort !== undefined) {
    if (typeof payload.sort !== "number") {
      throw badRequest("Sort must be a number");
    }
    updates.sort = payload.sort;
  }

  if (Object.keys(updates).length === 0) {
    throw badRequest("No valid fields to update");
  }

  updates.updated_at = new Date().toISOString();

  const result = await runQuery(
    r
      .table("cards")
      .get(card.id)
      .update(updates, { returnChanges: true })
  );

  const updated = result?.changes?.[0]?.new_val ?? { ...card, ...updates };
  return json({ card: updated });
});

export const DELETE = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: null,
  });

  await cascadeDeleteCards([params.cardId]);
  return noContent();
});
