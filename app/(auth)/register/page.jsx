import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/options.js";
import { RegisterForm } from "./register-form.jsx";

export const metadata = {
  title: "Create account • Kitkap",
};

export default async function RegisterPage() {
  const session = await getServerSession(authOptions);
  if (session) {
    redirect("/");
  }

  return <RegisterForm />;
}
