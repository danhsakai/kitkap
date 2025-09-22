import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/options.js";
import { LoginForm } from "./login-form.jsx";

export const metadata = {
  title: "Sign in • Kitkap",
};

export default async function LoginPage({ searchParams }) {
  const session = await getServerSession(authOptions);
  if (session) {
    redirect("/");
  }

  const callbackUrl = typeof searchParams?.callbackUrl === "string" ? searchParams.callbackUrl : undefined;

  return <LoginForm callbackUrl={callbackUrl} />;
}
