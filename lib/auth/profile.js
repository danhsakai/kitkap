import { r, runQuery } from "@/lib/rethinkdb";

export async function syncUserProfile(user, account) {
  if (!user) {
    return null;
  }

  const email = user.email?.toLowerCase();
  if (!email) {
    return null;
  }

  const provider = account?.provider ?? user.provider ?? "credentials";
  const now = new Date().toISOString();

  if (user.id) {
    const updatePayload = {
      name: user.name ?? "",
      avatar: user.image ?? user.avatar ?? null,
      provider,
      email,
      last_login_at: now,
      updated_at: now,
    };

    const result = await runQuery(
      r
        .table("users")
        .get(user.id)
        .update(updatePayload, { returnChanges: true })
    );

    if ((result?.skipped ?? 0) === 0 || (result?.changes?.length ?? 0) > 0) {
      return result?.changes?.[0]?.new_val ?? { ...updatePayload, id: user.id };
    }
  }

  const existingRows = await runQuery(
    r.table("users").getAll(email, { index: "email" }).limit(1).coerceTo("array")
  );

  const existing = existingRows[0];
  if (existing) {
    await runQuery(
      r
        .table("users")
        .get(existing.id)
        .update(
          {
            name: user.name ?? existing.name ?? "",
            avatar: user.image ?? user.avatar ?? existing.avatar ?? null,
            provider,
            last_login_at: now,
            updated_at: now,
          },
          { returnChanges: false }
        )
    );

    return existing;
  }

  const insertDoc = {
    name: user.name ?? "",
    email,
    avatar: user.image ?? user.avatar ?? null,
    provider,
    created_at: now,
    updated_at: now,
    last_login_at: now,
  };

  const insertResult = await runQuery(
    r.table("users").insert(insertDoc, { returnChanges: true })
  );

  return insertResult?.changes?.[0]?.new_val ?? insertDoc;
}
