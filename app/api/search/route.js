import { json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireProjectMembership } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";
import { escapeRegExp } from "@/lib/utils/regex.js";

function parseLimit(value) {
  if (!value) {
    return 25;
  }

  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw badRequest("limit must be a positive number");
  }

  return Math.min(parsed, 100);
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw badRequest("Invalid date filter");
  }

  return date.toISOString();
}

export const GET = withErrorHandling(async (request) => {
  const session = await requireSession();
  const { searchParams } = request.nextUrl;

  const limit = parseLimit(searchParams.get("limit"));
  const projectId = searchParams.get("projectId");
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");
  const assigneeId = searchParams.get("assigneeId");
  const tagId = searchParams.get("tagId");
  const dueBefore = parseDate(searchParams.get("dueBefore"));
  const dueAfter = parseDate(searchParams.get("dueAfter"));
  const queryString = searchParams.get("q")?.trim();

  let projectIds = [];

  if (projectId) {
    await requireProjectMembership(projectId, session.user.id);
    projectIds = [projectId];
  } else {
    const memberships = await runQuery(
      r
        .table("project_members")
        .getAll(session.user.id, { index: "user_id" })
        .pluck("project_id")
        .coerceTo("array")
    );

    projectIds = memberships.map((membership) => membership.project_id);
  }

  if (projectIds.length === 0) {
    return json({ cards: [] });
  }

  let cardsQuery = r
    .table("cards")
    .filter((row) => r.expr(projectIds).contains(row("project_id")));

  if (queryString) {
    const pattern = `(?i)${escapeRegExp(queryString)}`;
    cardsQuery = cardsQuery.filter((row) =>
      row("title")
        .match(pattern)
        .default(false)
        .or(row("description").match(pattern).default(false))
    );
  }

  if (status) {
    cardsQuery = cardsQuery.filter({ status: status.toLowerCase() });
  }

  if (priority) {
    cardsQuery = cardsQuery.filter({ priority: priority.toLowerCase() });
  }

  if (assigneeId) {
    cardsQuery = cardsQuery.filter((row) =>
      r
        .table("card_assignees")
        .getAll(row("id"), { index: "card_id" })
        .filter({ user_id: assigneeId })
        .count()
        .gt(0)
    );
  }

  if (tagId) {
    cardsQuery = cardsQuery.filter((row) =>
      r
        .table("card_tag_map")
        .getAll(row("id"), { index: "card_id" })
        .filter({ tag_id: tagId })
        .count()
        .gt(0)
    );
  }

  if (dueBefore) {
    cardsQuery = cardsQuery.filter((row) =>
      row("due_at").default(null).ne(null).and(row("due_at").lt(dueBefore))
    );
  }

  if (dueAfter) {
    cardsQuery = cardsQuery.filter((row) =>
      row("due_at").default(null).ne(null).and(row("due_at").gt(dueAfter))
    );
  }

  const cards = await runQuery(
    cardsQuery.orderBy(r.desc("updated_at")).limit(limit).coerceTo("array")
  );

  return json({ cards });
});
