import { json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { r, runQuery } from "@/lib/rethinkdb";

function parseBoolean(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = value.toString().toLowerCase();
  if (["true", "1", "yes"].includes(normalized)) {
    return true;
  }
  if (["false", "0", "no"].includes(normalized)) {
    return false;
  }

  return null;
}

export const GET = withErrorHandling(async (request) => {
  const session = await requireSession();
  const { searchParams } = request.nextUrl;

  const readFilter = parseBoolean(searchParams.get("read"));
  const projectId = searchParams.get("projectId");

  let query = r.table("notifications").getAll(session.user.id, { index: "user_id" });

  if (projectId) {
    query = query.filter({ project_id: projectId });
  }

  if (readFilter !== null) {
    query = query.filter({ read: readFilter });
  }

  const notifications = await runQuery(
    query.orderBy(r.desc("created_at")).coerceTo("array")
  );

  return json({ notifications });
});

export const PATCH = withErrorHandling(async (request) => {
  const session = await requireSession();
  const payload = await readJson(request);

  const ids = Array.isArray(payload.ids) ? payload.ids : [];
  const markRead = payload.read === undefined ? true : Boolean(payload.read);
  const now = new Date().toISOString();

  if (!payload.all && ids.length === 0) {
    throw badRequest("Provide ids to update or set all=true");
  }

  if (ids.length > 0) {
    const result = await runQuery(
      r
        .table("notifications")
        .getAll(r.args(ids))
        .filter({ user_id: session.user.id })
        .update({ read: markRead, read_at: markRead ? now : null })
    );

    return json({ updated: result.replaced ?? 0 });
  }

  let query = r.table("notifications").getAll(session.user.id, { index: "user_id" });
  if (payload.projectId) {
    query = query.filter({ project_id: payload.projectId });
  }

  const result = await runQuery(
    query.update({ read: markRead, read_at: markRead ? now : null })
  );

  return json({ updated: result.replaced ?? 0 });
});
