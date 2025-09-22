import { getServerSession } from "next-auth";
import { authOptions } from "./options.js";
import { ApiError } from "@/lib/api/errors.js";

export async function requireSession() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    throw new ApiError(401, "Unauthorized");
  }

  return session;
}

export async function getOptionalSession() {
  return getServerSession(authOptions);
}
