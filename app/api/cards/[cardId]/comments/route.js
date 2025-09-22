import { created, json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

function normalizeMentions(list) {
  if (!Array.isArray(list)) {
    return [];
  }

  return Array.from(new Set(list.filter((item) => typeof item === "string" && item.trim())));
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  const comments = await runQuery(
    r
      .table("comments")
      .getAll(params.cardId, { index: "card_id" })
      .orderBy("created_at")
      .eqJoin("user_id", r.table("users"))
      .map((row) => ({
        id: row("left")("id"),
        card_id: row("left")("card_id"),
        user_id: row("left")("user_id"),
        parent_id: row("left")("parent_id"),
        content: row("left")("content"),
        content_type: row("left")("content_type"),
        mentions: row("left")("mentions"),
        created_at: row("left")("created_at"),
        user: row("right").without("password_hash"),
      }))
      .coerceTo("array")
  );

  return json({ comments });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor", "viewer"],
    cardRoles: ["editor", "commenter"],
  });

  const payload = await readJson(request);
  const content = payload?.content?.trim();
  if (!content) {
    throw badRequest("content is required");
  }

  const parentId = payload.parentId ?? null;
  if (parentId) {
    const parent = await runQuery(r.table("comments").get(parentId));
    if (!parent || parent.card_id !== params.cardId) {
      throw notFound("Parent comment not found");
    }
  }

  const mentions = normalizeMentions(payload.mentions);
  const contentType = (payload.content_type ?? payload.format ?? "plain").toLowerCase();

  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("comments")
      .insert(
        {
          card_id: params.cardId,
          user_id: session.user.id,
          parent_id: parentId,
          content,
          content_type: contentType,
          mentions,
          created_at: now,
        },
        { returnChanges: true }
      )
  );

  const comment = insertResult?.changes?.[0]?.new_val;
  return created({ comment });
});
