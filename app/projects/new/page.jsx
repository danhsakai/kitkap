import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/options.js";

export const metadata = {
  title: "New project • Kitkap",
};

export default async function NewProjectPage() {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-20">
        <header>
          <p className="text-xs uppercase tracking-wide text-slate-500">Projects</p>
          <h1 className="text-3xl font-semibold text-white">Create a new project</h1>
          <p className="mt-2 text-sm text-slate-400">
            UI coming soon. For now, create projects via the API or seed scripts.
          </p>
        </header>
      </main>
    </div>
  );
}
