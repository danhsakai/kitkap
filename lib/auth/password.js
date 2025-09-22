import bcrypt from "bcryptjs";

export async function hashPassword(plain) {
  if (!plain) {
    throw new Error("Password is required");
  }

  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plain, salt);
}

export async function verifyPassword(plain, hash) {
  if (!hash) {
    return false;
  }

  return bcrypt.compare(plain, hash);
}
