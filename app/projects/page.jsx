import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/options.js";
import { r, runQuery } from "@/lib/rethinkdb";

export const metadata = {
  title: "Projects • Kitkap",
};

export default async function ProjectsPage() {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  const memberships = await runQuery(
    r
      .table("project_members")
      .getAll(session.user.id, { index: "user_id" })
      .coerceTo("array")
  );

  if (memberships.length === 0) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-50">
        <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-16">
          <header>
            <h1 className="text-3xl font-semibold">Your projects</h1>
            <p className="mt-2 text-sm text-slate-400">
              Create a project to start planning work with your team.
            </p>
          </header>
          <div className="rounded-2xl border border-dashed border-slate-800 p-12 text-center">
            <p className="text-sm text-slate-400">You&apos;re not a member of any project yet.</p>
            <Link
              href="/projects/new"
              className="mt-6 inline-flex items-center justify-center rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-400"
            >
              Create a project
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const projectIds = memberships.map((membership) => membership.project_id);

  const projects = await runQuery(
    r
      .table("projects")
      .getAll(r.args(projectIds))
      .coerceTo("array")
  );

  const membershipByProject = new Map(
    memberships.map((membership) => [membership.project_id, membership])
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-16">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-semibold">Your projects</h1>
            <p className="mt-2 text-sm text-slate-400">
              Select a project to see its board.
            </p>
          </div>
          <Link
            href="/projects/new"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-violet-400"
          >
            + New project
          </Link>
        </header>

        <ul className="grid gap-4 md:grid-cols-2">
          {projects.map((project) => {
            const membership = membershipByProject.get(project.id);
            return (
              <li key={project.id}>
                <Link
                  href={`/projects/${project.id}`}
                  className="block rounded-xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-violet-400"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-white">{project.name}</h2>
                      <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">
                        {membership?.role ?? "member"}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                      {project.visibility === "team" ? "Team" : "Private"}
                    </span>
                  </div>
                  {project.key ? (
                    <p className="mt-3 text-sm text-slate-400">Key: {project.key}</p>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
