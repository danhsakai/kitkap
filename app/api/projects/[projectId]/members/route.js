import { created, json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import {
  ensureProjectExists,
  requireProjectMembership,
} from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

const ROLES = new Set(["owner", "editor", "viewer"]);

function validateRole(role) {
  if (!role) {
    return "viewer";
  }

  const normalized = role.toLowerCase();
  if (!ROLES.has(normalized)) {
    throw badRequest("Invalid role");
  }

  return normalized;
}

async function findUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  const rows = await runQuery(
    r.table("users").getAll(normalized, { index: "email" }).limit(1).coerceTo("array")
  );

  return rows[0] ?? null;
}

async function ensureMembershipDoesNotExist(projectId, userId) {
  const membership = await runQuery(
    r
      .table("project_members")
      .getAll([projectId, userId], { index: "project_user" })
      .count()
  );

  if (membership > 0) {
    throw conflict("User already a member");
  }
}

async function ensureAnotherOwnerRemains(projectId, userIdToRemove) {
  const owners = await runQuery(
    r
      .table("project_members")
      .getAll(projectId, { index: "project_id" })
      .filter({ role: "owner" })
      .coerceTo("array")
  );

  if (owners.length <= 1 && owners[0]?.user_id === userIdToRemove) {
    throw badRequest("Project must retain at least one owner");
  }
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await requireProjectMembership(projectId, session.user.id);

  const members = await runQuery(
    r
      .table("project_members")
      .getAll(projectId, { index: "project_id" })
      .eqJoin("user_id", r.table("users"))
      .map((row) => ({
        id: row("left")("id"),
        project_id: row("left")("project_id"),
        user_id: row("left")("user_id"),
        role: row("left")("role"),
        invited_by: row("left")("invited_by"),
        created_at: row("left")("created_at"),
        user: row("right").without("password_hash"),
      }))
      .coerceTo("array")
  );

  return json({ members });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner"]);

  const payload = await readJson(request);
  const role = validateRole(payload.role);

  let targetUserId = payload.userId;

  if (!targetUserId) {
    if (!payload.email) {
      throw badRequest("userId or email is required");
    }

    const user = await findUserByEmail(payload.email);
    if (!user) {
      throw notFound("User not found");
    }

    targetUserId = user.id;
  } else {
    const userExists = await runQuery(r.table("users").get(targetUserId));
    if (!userExists) {
      throw notFound("User not found");
    }
  }

  if (targetUserId === session.user.id) {
    throw badRequest("Cannot modify your own membership with this endpoint");
  }

  await ensureMembershipDoesNotExist(projectId, targetUserId);

  const now = new Date().toISOString();
  const insertResult = await runQuery(
    r.table("project_members").insert(
      {
        project_id: projectId,
        user_id: targetUserId,
        role,
        invited_by: session.user.id,
        created_at: now,
      },
      { returnChanges: true }
    )
  );

  const membership = insertResult?.changes?.[0]?.new_val;
  return created({ membership });
});

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner"]);

  const payload = await readJson(request);
  const targetUserId = payload.userId;
  const role = validateRole(payload.role);

  if (!targetUserId) {
    throw badRequest("userId is required");
  }

  if (targetUserId === session.user.id && role !== "owner") {
    throw badRequest("Cannot demote yourself from owner");
  }

  const existing = await runQuery(
    r
      .table("project_members")
      .getAll([projectId, targetUserId], { index: "project_user" })
      .limit(1)
      .coerceTo("array")
  );

  if (!existing[0]) {
    throw notFound("Membership not found");
  }

  if (existing[0].role === "owner" && role !== "owner") {
    await ensureAnotherOwnerRemains(projectId, targetUserId);
  }

  const result = await runQuery(
    r
      .table("project_members")
      .get(existing[0].id)
      .update({ role }, { returnChanges: true })
  );

  const membership = result?.changes?.[0]?.new_val ?? existing[0];
  return json({ membership });
});

export const DELETE = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { projectId } = params;

  await ensureProjectExists(projectId);
  await requireProjectMembership(projectId, session.user.id, ["owner"]);

  const payload = await readJson(request);
  const targetUserId = payload.userId;

  if (!targetUserId) {
    throw badRequest("userId is required");
  }

  if (targetUserId === session.user.id) {
    throw badRequest("Owners cannot remove themselves");
  }

  const membershipRows = await runQuery(
    r
      .table("project_members")
      .getAll([projectId, targetUserId], { index: "project_user" })
      .limit(1)
      .coerceTo("array")
  );

  const membership = membershipRows[0];
  if (!membership) {
    throw notFound("Membership not found");
  }

  if (membership.role === "owner") {
    await ensureAnotherOwnerRemains(projectId, targetUserId);
  }

  await runQuery(r.table("project_members").get(membership.id).delete());

  return noContent();
});
