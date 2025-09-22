import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options.js";
import { r, runQuery } from "@/lib/rethinkdb";
import { requireProjectMembership } from "@/lib/api/permissions.js";

export const metadata = {
  title: "Project • Kitkap",
};

export default async function ProjectBoardPage({ params }) {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  const project = await runQuery(r.table("projects").get(params.projectId));
  if (!project) {
    notFound();
  }

  let membership;
  try {
    membership = await requireProjectMembership(project.id, session.user.id);
  } catch (error) {
    redirect("/projects");
  }

  const columns = await runQuery(
    r
      .table("columns")
      .getAll(project.id, { index: "project_id" })
      .orderBy("sort")
      .coerceTo("array")
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-16">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Project</p>
            <h1 className="text-3xl font-semibold text-white">{project.name}</h1>
            <p className="text-sm text-slate-400">Role: {membership.role}</p>
          </div>
          <span className="rounded-full border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300">
            {project.visibility === "team" ? "Team" : "Private"}
          </span>
        </header>

        <section className="grid gap-4 overflow-x-auto sm:grid-cols-2 lg:grid-cols-4">
          {columns.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-400">
              No columns yet. Create one to start organizing work.
            </div>
          ) : (
            columns.map((column) => (
              <article
                key={column.id}
                className="flex max-h-[70vh] flex-col rounded-xl border border-slate-800 bg-slate-900/70"
              >
                <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                  <h2 className="text-sm font-semibold text-white">{column.name}</h2>
                  {typeof column.wip_limit === "number" ? (
                    <span className="rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-300">
                      WIP {column.wip_limit}
                    </span>
                  ) : null}
                </header>
                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
                  {/* Cards will be rendered client-side in future work */}
                  <p className="text-xs text-slate-500">Cards coming soon…</p>
                </div>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
