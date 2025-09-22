import { withErrorHandling, json } from "@/lib/api/http.js";
import { notFound } from "@/lib/api/errors.js";
import { requireSession } from "@/lib/auth/session.js";
import { r, runQuery } from "@/lib/rethinkdb";
import { serializeUser } from "@/lib/api/serialize.js";

export const GET = withErrorHandling(async () => {
  const session = await requireSession();
  const user = await runQuery(r.table("users").get(session.user.id));

  if (!user) {
    throw notFound("User not found");
  }

  return json({ user: serializeUser(user) });
});
