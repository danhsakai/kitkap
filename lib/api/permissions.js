import { forbidden, notFound } from "./errors.js";
import { r, runQuery } from "@/lib/rethinkdb";

const PROJECT_ROLE_PRIORITY = {
  owner: 3,
  editor: 2,
  viewer: 1,
};

function normalizeAllowedRoles(roles) {
  if (!roles || roles.length === 0) {
    return null;
  }

  return Array.isArray(roles) ? roles : [roles];
}

export async function getProjectMembership(projectId, userId) {
  const rows = await runQuery(
    r
      .table("project_members")
      .getAll([projectId, userId], { index: "project_user" })
      .limit(1)
      .coerceTo("array")
  );

  return rows[0] ?? null;
}

export async function requireProjectMembership(projectId, userId, allowedRoles = null) {
  const membership = await getProjectMembership(projectId, userId);
  if (!membership) {
    throw forbidden("Not a member of this project");
  }

  const normalizedRoles = normalizeAllowedRoles(allowedRoles);
  if (normalizedRoles && !normalizedRoles.includes(membership.role)) {
    throw forbidden("Insufficient project permissions");
  }

  return membership;
}

export function hasProjectPower(membership, minimumRole) {
  if (!membership) {
    return false;
  }

  const minPriority = PROJECT_ROLE_PRIORITY[minimumRole];
  if (!minPriority) {
    return false;
  }

  const userPriority = PROJECT_ROLE_PRIORITY[membership.role] ?? 0;
  return userPriority >= minPriority;
}

export async function ensureProjectExists(projectId) {
  const project = await runQuery(r.table("projects").get(projectId));
  if (!project) {
    throw notFound("Project not found");
  }

  return project;
}

async function getCard(cardId) {
  const card = await runQuery(r.table("cards").get(cardId));
  if (!card) {
    throw notFound("Card not found");
  }

  return card;
}

async function getCardAssignment(cardId, userId) {
  const rows = await runQuery(
    r
      .table("card_assignees")
      .getAll([cardId, userId], { index: "card_user" })
      .limit(1)
      .coerceTo("array")
  );

  return rows[0] ?? null;
}

export async function requireCardAccess(cardId, userId, { projectRoles, cardRoles }) {
  const card = await getCard(cardId);
  const membership = await requireProjectMembership(card.project_id, userId);

  const normalizedProjectRoles = normalizeAllowedRoles(projectRoles);
  if (!normalizedProjectRoles || normalizedProjectRoles.includes(membership.role)) {
    return { card, membership, assignment: null };
  }

  const normalizedCardRoles = normalizeAllowedRoles(cardRoles);
  if (!normalizedCardRoles) {
    throw forbidden("Insufficient permissions for this card");
  }

  const assignment = await getCardAssignment(cardId, userId);
  if (!assignment) {
    throw forbidden("Insufficient permissions for this card");
  }

  if (!normalizedCardRoles.includes(assignment.role_in_card ?? "")) {
    throw forbidden("Insufficient permissions for this card");
  }

  return { card, membership, assignment };
}

export async function ensureColumn(columnId) {
  const column = await runQuery(r.table("columns").get(columnId));
  if (!column) {
    throw notFound("Column not found");
  }

  return column;
}

export async function ensureCardInProject(cardId, projectId) {
  const card = await runQuery(r.table("cards").get(cardId));
  if (!card) {
    throw notFound("Card not found");
  }

  if (card.project_id !== projectId) {
    throw forbidden("Card does not belong to this project");
  }

  return card;
}
