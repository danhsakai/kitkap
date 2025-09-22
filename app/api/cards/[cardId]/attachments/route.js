import { created, json, noContent, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, notFound } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { requireCardAccess } from "@/lib/api/permissions.js";
import { r, runQuery } from "@/lib/rethinkdb";

const ATTACHMENT_TYPES = new Set(["file", "link"]);

function normalizeType(type) {
  const t = type?.toLowerCase();
  if (!ATTACHMENT_TYPES.has(t)) {
    throw badRequest("type must be 'file' or 'link'");
  }
  return t;
}

export const GET = withErrorHandling(async (_request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: null,
    cardRoles: null,
  });

  const attachments = await runQuery(
    r
      .table("attachments")
      .getAll(params.cardId, { index: "card_id" })
      .orderBy(r.desc("created_at"))
      .coerceTo("array")
  );

  return json({ attachments });
});

export const POST = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const type = normalizeType(payload.type);
  const name = payload?.name?.trim() ?? "";
  const url = payload?.url?.trim();

  if (!url) {
    throw badRequest("url is required");
  }

  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("attachments")
      .insert(
        {
          card_id: params.cardId,
          type,
          name,
          url,
          size: payload.size ?? null,
          mime: payload.mime ?? null,
          preview: payload.preview ?? null,
          created_by: session.user.id,
          created_at: now,
        },
        { returnChanges: true }
      )
  );

  const attachment = insertResult?.changes?.[0]?.new_val;
  return created({ attachment });
});

export const DELETE = withErrorHandling(async (request, { params }) => {
  const session = await requireSession();
  await requireCardAccess(params.cardId, session.user.id, {
    projectRoles: ["owner", "editor"],
    cardRoles: ["editor"],
  });

  const payload = await readJson(request);
  const attachmentId = payload.id ?? payload.attachmentId;
  if (!attachmentId) {
    throw badRequest("attachment id is required");
  }

  const attachment = await runQuery(r.table("attachments").get(attachmentId));
  if (!attachment || attachment.card_id !== params.cardId) {
    throw notFound("Attachment not found");
  }

  await runQuery(r.table("attachments").get(attachmentId).delete());

  return noContent();
});
