import { json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import {
  ensureProjectExists,
  requireProjectMembership,
} from "@/lib/api/permissions.js";
import { cascadeDeleteCards } from "@/lib/api/cardLifecycle.js";
import { r, runQuery } from "@/lib/rethinkdb";

const VISIBILITY_VALUES = new Set(["private", "team"]);

function normalizeVisibility(value) {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (!VISIBILITY_VALUES.has(normalized)) {
    throw badRequest("Invalid visibility value");
  }

  return normalized;
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  const membership = await requireProjectMembership(projectId, session.user.id);
  const project = await ensureProjectExists(projectId);

  return json({ project, membership });
});

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner"]);

  const payload = await readJson(request);

  const updates = {};
  if (payload.name !== undefined) {
    const name = payload.name.trim();
    if (!name) {
      throw badRequest("Project name cannot be empty");
    }
    updates.name = name;
  }

  if (payload.key !== undefined) {
    const key = payload.key?.trim() ?? null;
    if (key) {
      const conflictCount = await runQuery(
        r
          .table("projects")
          .filter((row) =>
            row("id")
              .ne(projectId)
              .and(row("key").default("").downcase().eq(key.toLowerCase()))
          )
          .count()
      );

      if (conflictCount > 0) {
        throw conflict("Project key already exists");
      }
    }

    updates.key = key;
  }

  if (payload.visibility !== undefined) {
    const visibility = normalizeVisibility(payload.visibility);
    if (visibility) {
      updates.visibility = visibility;
    }
  }

  if (Object.keys(updates).length === 0) {
    throw badRequest("No valid fields to update");
  }

  updates.updated_at = new Date().toISOString();

  const result = await runQuery(
    r
      .table("projects")
      .get(projectId)
      .update(updates, { returnChanges: true })
  );

  const project = result?.changes?.[0]?.new_val;
  return json({ project });
});

async function cascadeDeleteProject(projectId) {
  const cardIdRows = await runQuery(
    r
      .table("cards")
      .getAll(projectId, { index: "project_id" })
      .pluck("id")
      .coerceTo("array")
  );
  const cardIds = cardIdRows.map((row) => row.id);

  await cascadeDeleteCards(cardIds);

  const cleanupTasks = [
    r.table("project_members").getAll(projectId, { index: "project_id" }).delete(),
    r.table("columns").getAll(projectId, { index: "project_id" }).delete(),
    r.table("card_tags").getAll(projectId, { index: "project_id" }).delete(),
    r.table("activities").getAll(projectId, { index: "project_id" }).delete(),
    r.table("notifications").getAll(projectId, { index: "project_id" }).delete(),
  ];

  for (const query of cleanupTasks) {
    await runQuery(query);
  }
}

export const DELETE = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner"]);

  await cascadeDeleteProject(projectId);
  await runQuery(r.table("projects").get(projectId).delete());

  return noContent();
});
