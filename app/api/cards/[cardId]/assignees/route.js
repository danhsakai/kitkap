import { created, json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireCardAccess, getProjectMembership } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

const CARD_ROLES = new Set(["editor", "commenter"]);

function normalizeCardRole(value) {
  if (!value) {
    return "editor";
  }

  const role = value.toLowerCase();
  if (!CARD_ROLES.has(role)) {
    throw badRequest("Invalid role_in_card value");
  }

  return role;
}

function sanitizeAssignee(row) {
  return {
    id: row.id,
    card_id: row.card_id,
    user_id: row.user_id,
    role_in_card: row.role_in_card,
    user: row.user,
  };
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  const assignees = await runQuery(
    r
      .table("card_assignees")
      .getAll(params.cardId, { index: "card_id" })
      .eqJoin("user_id", r.table("users"))
      .map((row) => ({
        id: row("left")("id"),
        card_id: row("left")("card_id"),
        user_id: row("left")("user_id"),
        role_in_card: row("left")("role_in_card"),
        user: row("right").without("password_hash"),
      }))
      .coerceTo("array")
  );

  return json({ assignees });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const targetUserId = payload.userId;
  if (!targetUserId) {
    throw badRequest("userId is required");
  }

  const role = normalizeCardRole(payload.role_in_card ?? payload.role);

  const targetMembership = await getProjectMembership(card.project_id, targetUserId);
  if (!targetMembership) {
    throw conflict("User is not a member of the project");
  }

  const userRecord = await runQuery(r.table("users").get(targetUserId));
  if (!userRecord) {
    throw notFound("User not found");
  }

  const existing = await runQuery(
    r
      .table("card_assignees")
      .getAll([card.id, targetUserId], { index: "card_user" })
      .limit(1)
      .coerceTo("array")
  );

  const now = new Date().toISOString();

  if (existing[0]) {
    if (existing[0].role_in_card === role) {
      return json({ assignee: sanitizeAssignee({ ...existing[0], user: userRecord }) });
    }

    const result = await runQuery(
      r
        .table("card_assignees")
        .get(existing[0].id)
        .update({ role_in_card: role, updated_at: now }, { returnChanges: true })
    );

    const updated = result?.changes?.[0]?.new_val ?? { ...existing[0], role_in_card: role };
    return json({ assignee: sanitizeAssignee({ ...updated, user: userRecord }) });
  }

  const insertResult = await runQuery(
    r
      .table("card_assignees")
      .insert(
        {
          card_id: card.id,
          user_id: targetUserId,
          role_in_card: role,
          created_at: now,
          updated_at: now,
        },
        { returnChanges: true }
      )
  );

  const assignee = insertResult?.changes?.[0]?.new_val;
  return created({ assignee: sanitizeAssignee({ ...assignee, user: userRecord }) });
});

export const DELETE = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const targetUserId = payload.userId;
  if (!targetUserId) {
    throw badRequest("userId is required");
  }

  const existing = await runQuery(
    r
      .table("card_assignees")
      .getAll([card.id, targetUserId], { index: "card_user" })
      .limit(1)
      .coerceTo("array")
  );

  if (!existing[0]) {
    throw notFound("Assignment not found");
  }

  await runQuery(r.table("card_assignees").get(existing[0].id).delete());

  return noContent();
});
