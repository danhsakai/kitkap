import { created, json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

function normalizeTagName(name) {
  const trimmed = name?.trim();
  if (!trimmed) {
    throw badRequest("Tag name is required");
  }

  return trimmed;
}

async function findTagByName(projectId, name) {
  const lower = name.toLowerCase();
  const rows = await runQuery(
    r
      .table("card_tags")
      .getAll(projectId, { index: "project_id" })
      .filter((row) => row("name").downcase().eq(lower))
      .limit(1)
      .coerceTo("array")
  );

  return rows[0] ?? null;
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  const tags = await runQuery(
    r
      .table("card_tag_map")
      .getAll(params.cardId, { index: "card_id" })
      .eqJoin("tag_id", r.table("card_tags"))
      .map((row) => ({
        assignment_id: row("left")("id"),
        card_id: row("left")("card_id"),
        tag_id: row("left")("tag_id"),
        tag: row("right"),
      }))
      .coerceTo("array")
  );

  return json({ tags });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  const { card } = await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  let tagId = payload.tagId;
  let tagRecord = null;

  if (tagId) {
    tagRecord = await runQuery(r.table("card_tags").get(tagId));
    if (!tagRecord || tagRecord.project_id !== card.project_id) {
      throw notFound("Tag not found in this project");
    }
  } else if (payload.name) {
    const name = normalizeTagName(payload.name);
    tagRecord = await findTagByName(card.project_id, name);

    if (!tagRecord) {
      const now = new Date().toISOString();
      const insertResult = await runQuery(
        r
          .table("card_tags")
          .insert(
            {
              project_id: card.project_id,
              name,
              color: payload.color ?? null,
              created_at: now,
            },
            { returnChanges: true }
          )
      );

      tagRecord = insertResult?.changes?.[0]?.new_val;
    }

    tagId = tagRecord.id;
  } else {
    throw badRequest("Provide tagId or name");
  }

  const existing = await runQuery(
    r
      .table("card_tag_map")
      .getAll(params.cardId, { index: "card_id" })
      .filter({ tag_id: tagId })
      .count()
  );

  if (existing > 0) {
    throw conflict("Tag already assigned to this card");
  }

  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("card_tag_map")
      .insert(
        {
          card_id: card.id,
          tag_id: tagId,
          created_at: now,
        },
        { returnChanges: true }
      )
  );

  const assignment = insertResult?.changes?.[0]?.new_val;
  return created({ assignment, tag: tagRecord });
});

export const DELETE = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const tagId = payload.tagId;
  if (!tagId) {
    throw badRequest("tagId is required");
  }

  const existing = await runQuery(
    r
      .table("card_tag_map")
      .getAll(params.cardId, { index: "card_id" })
      .filter({ tag_id: tagId })
      .limit(1)
      .coerceTo("array")
  );

  if (!existing[0]) {
    throw notFound("Tag assignment not found");
  }

  await runQuery(r.table("card_tag_map").get(existing[0].id).delete());

  return noContent();
});
