import { created, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { hashPassword } from "@/lib/auth/password.js";
import { serializeUser } from "@/lib/api/serialize.js";
import { r, runQuery } from "@/lib/rethinkdb";

function validateEmail(email) {
  if (!email) {
    throw badRequest("Email is required");
  }

  const normalized = email.trim().toLowerCase();
  const emailPattern = /.+@.+\..+/;
  if (!emailPattern.test(normalized)) {
    throw badRequest("Invalid email address");
  }

  return normalized;
}

function validatePassword(password) {
  if (!password || password.length < 8) {
    throw badRequest("Password must be at least 8 characters long");
  }

  return password;
}

export const POST = withErrorHandling(async (request) => {
  const payload = await readJson(request);

  const name = payload?.name?.trim() ?? "";
  const email = validateEmail(payload?.email);
  const password = validatePassword(payload?.password);

  const existing = await runQuery(
    r.table("users").getAll(email, { index: "email" }).count()
  );

  if (existing > 0) {
    throw conflict("An account with this email already exists");
  }

  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  const insertResult = await runQuery(
    r
      .table("users")
      .insert(
        {
          name,
          email,
          provider: "credentials",
          password_hash: passwordHash,
          created_at: now,
          updated_at: now,
          last_login_at: null,
        },
        { returnChanges: true }
      )
  );

  const user = insertResult?.changes?.[0]?.new_val;
  return created({ user: serializeUser(user) });
});
