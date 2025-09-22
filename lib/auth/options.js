import CredentialsProvider from "next-auth/providers/credentials";
import { verifyPassword } from "./password.js";
import { r, runQuery } from "@/lib/rethinkdb";
import { syncUserProfile } from "./profile.js";

const devSecretFallback = "kitkap-dev-secret-please-set-nextauth-secret";

if (!process.env.NEXTAUTH_SECRET && process.env.NODE_ENV !== "production") {
  process.env.NEXTAUTH_SECRET = devSecretFallback;
}

const resolvedSecret = process.env.NEXTAUTH_SECRET;

if (!resolvedSecret) {
  throw new Error(
    "NEXTAUTH_SECRET environment variable is required. Set it in your deployment configuration."
  );
}

if (!process.env.NEXTAUTH_URL && process.env.NODE_ENV !== "production") {
  process.env.NEXTAUTH_URL = "http://localhost:3000";
}

function sanitizeUser(user) {
  if (!user) {
    return null;
  }

  const { password_hash: _passwordHash, ...rest } = user;
  return rest;
}

async function findUserByEmail(email) {
  if (!email) {
    return null;
  }

  const normalized = email.trim().toLowerCase();

  const results = await runQuery(
    r
      .table("users")
      .getAll(normalized, { index: "email" })
      .filter((row) => row("provider").default("credentials").eq("credentials"))
      .limit(1)
      .coerceTo("array")
  );

  return results[0] ?? null;
}

export const authOptions = {
  secret: resolvedSecret,
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email;
        const password = credentials?.password;

        if (!email || !password) {
          throw new Error("Email and password are required");
        }

        const user = await findUserByEmail(email);

        if (!user) {
          throw new Error("Invalid email or password");
        }

        const valid = await verifyPassword(password, user.password_hash);
        if (!valid) {
          throw new Error("Invalid email or password");
        }

        if (user.disabled_at) {
          throw new Error("Account is disabled");
        }

        return sanitizeUser(user);
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account }) {
      await syncUserProfile(user, account);
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.name = user.name;
        token.email = user.email;
        token.image = user.avatar;
      }

      return token;
    },
    async session({ session, token }) {
      if (!session.user) {
        session.user = {};
      }

      if (token?.userId) {
        session.user.id = token.userId;
      }

      if (token?.name) {
        session.user.name = token.name;
      }

      if (token?.email) {
        session.user.email = token.email;
      }

      if (token?.image) {
        session.user.image = token.image;
      }

      return session;
    },
  },
};
