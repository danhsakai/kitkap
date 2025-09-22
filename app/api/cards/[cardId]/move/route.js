import { json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, forbidden } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { ensureColumn, requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

async function fetchCard(cardId) {
  return runQuery(r.table("cards").get(cardId));
}

function computeSortValue({ beforeCard, afterCard, columnId }) {
  if (beforeCard && beforeCard.column_id !== columnId) {
    throw badRequest("beforeId must reference a card in the target column");
  }

  if (afterCard && afterCard.column_id !== columnId) {
    throw badRequest("afterId must reference a card in the target column");
  }

  if (beforeCard && afterCard) {
    return (beforeCard.sort + afterCard.sort) / 2;
  }

  if (beforeCard) {
    return beforeCard.sort - 1;
  }

  if (afterCard) {
    return afterCard.sort + 1;
  }

  return null;
}

async function resolveSortValue(columnId, beforeId, afterId) {
  const [beforeCard, afterCard] = await Promise.all([
    beforeId ? fetchCard(beforeId) : Promise.resolve(null),
    afterId ? fetchCard(afterId) : Promise.resolve(null),
  ]);

  if (beforeId && !beforeCard) {
    throw badRequest("beforeId card not found");
  }

  if (afterId && !afterCard) {
    throw badRequest("afterId card not found");
  }

  const sortValue = computeSortValue({ beforeCard, afterCard, columnId });
  if (sortValue !== null) {
    return sortValue;
  }

  const lastCard = await runQuery(
    r
      .table("cards")
      .getAll(columnId, { index: "column_id" })
      .orderBy(r.desc("sort"))
      .limit(1)
      .coerceTo("array")
  );

  return lastCard[0]?.sort !== undefined ? lastCard[0].sort + 1000 : Date.now();
}

export const PATCH = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const toColumnId = payload.toColumnId;
  if (!toColumnId) {
    throw badRequest("toColumnId is required");
  }

  const targetColumn = await ensureColumn(toColumnId);
  if (targetColumn.project_id !== card.project_id) {
    throw forbidden("Cannot move card to a different project");
  }

  const beforeId = payload.beforeId ?? null;
  const afterId = payload.afterId ?? null;

  if (beforeId === params.cardId || afterId === params.cardId) {
    throw badRequest("beforeId/afterId cannot reference the card being moved");
  }

  const sortValue = await resolveSortValue(toColumnId, beforeId, afterId);

  const updates = {
    column_id: toColumnId,
    sort: sortValue,
    updated_at: new Date().toISOString(),
  };

  const result = await runQuery(
    r
      .table("cards")
      .get(card.id)
      .update(updates, { returnChanges: true })
  );

  const updated = result?.changes?.[0]?.new_val ?? { ...card, ...updates };
  return json({ card: updated });
});
